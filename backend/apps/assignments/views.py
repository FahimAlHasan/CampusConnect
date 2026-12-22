"""Assignment management and reference file JSON views."""

import mimetypes
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.db.models import Q
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.views.decorators.http import require_GET, require_http_methods

from apps.accounts.models import User
from apps.assignments.models import Assignment, Submission
from apps.assignments.serializers import serialize_assignment, serialize_submission
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required
from apps.courses.models import Course, Enrollment
from apps.courses.views import _can_manage_course
from apps.notifications.models import Notification
from apps.notifications.services import notify_course_students, notify_users

ALLOWED_REFERENCE_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".txt",
    ".csv",
    ".zip",
    ".png",
    ".jpg",
    ".jpeg",
}
MAX_REFERENCE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB


def _validate_submission_file(uploaded, assignment: Assignment):
    extension = Path(uploaded.name).suffix.lower().lstrip(".")
    allowed = assignment.allowed_extension_list()
    if not extension or extension not in allowed:
        return f"Unsupported file format. Allowed formats: {', '.join(allowed).upper()}."
    max_size = assignment.max_file_size_mb * 1024 * 1024
    if uploaded.size > max_size:
        return f"File is too large. Maximum size is {assignment.max_file_size_mb} MB."
    return None


@require_http_methods(["GET", "POST"])
@api_login_required
def submissions_view(request, assignment_id: int):
    """Return scoped submissions or accept/replace the current student's file."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    user = request.user
    if not _can_view_assignment(user, assignment):
        return JsonResponse({"error": "You do not have permission to access these submissions."}, status=403)

    if request.method == "GET":
        submissions = Submission.objects.filter(assignment=assignment).select_related("student")
        if user.role == User.Role.STUDENT:
            submissions = submissions.filter(student=user)
        items = [serialize_submission(item) for item in submissions]
        return JsonResponse({"submissions": items, "count": len(items)})

    if user.role != User.Role.STUDENT:
        return JsonResponse({"error": "Only students can submit assignment files."}, status=403)

    uploaded = request.FILES.get("file")
    if uploaded is None:
        return JsonResponse({"error": "Please select a file to submit."}, status=400)

    now = timezone.now()
    is_late = now > assignment.deadline
    if is_late and not assignment.allow_late_submission:
        return JsonResponse({"error": "The deadline has passed and late submissions are closed."}, status=400)

    validation_error = _validate_submission_file(uploaded, assignment)
    if validation_error:
        return JsonResponse({"error": validation_error}, status=400)

    previous = Submission.objects.filter(assignment=assignment, student=user).first()
    if previous and now > assignment.deadline and not assignment.allow_late_submission:
        return JsonResponse({"error": "Submissions can no longer be replaced after the deadline."}, status=400)

    old_name = previous.file.name if previous and previous.file else None
    storage = previous.file.storage if previous and previous.file else None
    old_feedback_name = previous.feedback_file.name if previous and previous.feedback_file else None
    feedback_storage = previous.feedback_file.storage if previous and previous.feedback_file else None
    if previous:
        previous.file = uploaded
        previous.original_filename = Path(uploaded.name).name[:255]
        previous.file_size = uploaded.size
        previous.is_late = is_late
        previous.marks = None
        previous.feedback = ""
        previous.feedback_file = None
        previous.feedback_filename = ""
        previous.feedback_file_size = 0
        previous.graded_by = None
        previous.graded_at = None
        previous.save()
        submission = previous
    else:
        submission = Submission.objects.create(
            assignment=assignment,
            student=user,
            file=uploaded,
            original_filename=Path(uploaded.name).name[:255],
            file_size=uploaded.size,
            is_late=is_late,
        )

    if storage and old_name and old_name != submission.file.name:
        storage.delete(old_name)
    if feedback_storage and old_feedback_name:
        feedback_storage.delete(old_feedback_name)

    return JsonResponse(
        {
            "message": "Submission replaced successfully." if previous else "Assignment submitted successfully.",
            "submission": serialize_submission(submission),
        },
        status=200 if previous else 201,
    )


@require_GET
@api_login_required
def download_submission_view(request, assignment_id: int, submission_id: int):
    """Download a submission by its owner or a manager of the assignment's course."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    submission = get_object_or_404(
        Submission.objects.select_related("student"),
        pk=submission_id,
        assignment=assignment,
    )
    user = request.user
    if user.role == User.Role.STUDENT:
        permitted = submission.student_id == user.id and _can_view_assignment(user, assignment)
    else:
        permitted = _can_manage_course(user, assignment.course)
    if not permitted:
        return JsonResponse({"error": "You do not have permission to download this submission."}, status=403)

    try:
        file_handle = submission.file.open("rb")
    except FileNotFoundError as exc:
        raise Http404("Submission file not found on server.") from exc

    content_type, _ = mimetypes.guess_type(submission.original_filename)
    response = FileResponse(
        file_handle,
        as_attachment=True,
        filename=submission.original_filename,
        content_type=content_type or "application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _submission_access_allowed(user, assignment: Assignment, submission: Submission) -> bool:
    if user.role == User.Role.STUDENT:
        return submission.student_id == user.id and _can_view_assignment(user, assignment)
    return _can_manage_course(user, assignment.course)


@require_http_methods(["POST", "PATCH"])
@api_login_required
def grade_submission_view(request, assignment_id: int, submission_id: int):
    """Create or update a grade and optional feedback for a managed course submission."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    submission = get_object_or_404(
        Submission.objects.select_related("student"),
        pk=submission_id,
        assignment=assignment,
    )
    if not _can_manage_course(request.user, assignment.course):
        return JsonResponse({"error": "You do not have permission to grade this submission."}, status=403)

    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.POST
        feedback_file = request.FILES.get("feedback_file")
    else:
        data, error_response = parse_json_body(request)
        if error_response:
            return error_response
        feedback_file = None

    raw_marks = data.get("marks")
    try:
        marks = Decimal(str(raw_marks))
    except (InvalidOperation, TypeError, ValueError):
        return JsonResponse({"error": "Enter a valid numerical mark."}, status=400)
    if not marks.is_finite() or marks < 0 or marks > assignment.max_marks:
        return JsonResponse(
            {"error": f"Marks must be between 0 and {assignment.max_marks}."},
            status=400,
        )
    if marks != marks.quantize(Decimal("0.01")):
        return JsonResponse({"error": "Marks can have at most two decimal places."}, status=400)

    feedback = str(data.get("feedback", "")).strip()
    if feedback_file:
        file_error = _validate_reference_file(feedback_file)
        if file_error:
            return JsonResponse({"error": f"Invalid feedback file. {file_error}"}, status=400)

    old_feedback_name = submission.feedback_file.name if submission.feedback_file else None
    old_feedback_storage = submission.feedback_file.storage if submission.feedback_file else None
    remove_feedback = _parse_bool(data.get("remove_feedback_file", False))

    submission.marks = marks
    submission.feedback = feedback
    submission.graded_by = request.user
    submission.graded_at = timezone.now()
    if feedback_file:
        submission.feedback_file = feedback_file
        submission.feedback_filename = Path(feedback_file.name).name[:255]
        submission.feedback_file_size = feedback_file.size
    elif remove_feedback:
        submission.feedback_file = None
        submission.feedback_filename = ""
        submission.feedback_file_size = 0
    submission.save()

    if old_feedback_storage and old_feedback_name and (
        remove_feedback or (feedback_file and old_feedback_name != submission.feedback_file.name)
    ):
        old_feedback_storage.delete(old_feedback_name)

    notify_users(
        [submission.student_id],
        Notification.Type.GRADE,
        f"Grade posted: {assignment.title}",
        f"You received {marks:.2f} out of {assignment.max_marks} for {assignment.course.code}.",
        f"/assignments/{assignment.id}",
        f"grade:{submission.id}:{submission.graded_at.isoformat()}",
    )

    return JsonResponse(
        {"message": "Grade and feedback saved.", "submission": serialize_submission(submission)}
    )


@require_GET
@api_login_required
def download_feedback_file_view(request, assignment_id: int, submission_id: int):
    """Download feedback only for the submission owner or the course manager."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    submission = get_object_or_404(
        Submission.objects.select_related("student"),
        pk=submission_id,
        assignment=assignment,
    )
    if not _submission_access_allowed(request.user, assignment, submission):
        return JsonResponse({"error": "You do not have permission to download this feedback file."}, status=403)
    if submission.marks is None or not submission.feedback_file:
        raise Http404("Feedback file not found.")

    try:
        file_handle = submission.feedback_file.open("rb")
    except FileNotFoundError as exc:
        raise Http404("Feedback file not found on server.") from exc
    content_type, _ = mimetypes.guess_type(submission.feedback_filename)
    response = FileResponse(
        file_handle,
        as_attachment=True,
        filename=submission.feedback_filename,
        content_type=content_type or "application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _parse_bool(value, default=False) -> bool:
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "on"}:
        return True
    if text in {"0", "false", "no", "off"}:
        return False
    return default


def _parse_deadline(raw_value):
    text = str(raw_value or "").strip()
    if not text:
        return None, "Deadline is required."
    dt = parse_datetime(text)
    if dt is None:
        return None, "Enter a valid date and time."
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_current_timezone())
    return dt, None


def _parse_max_marks(raw_value):
    try:
        marks = Decimal(str(raw_value))
    except (InvalidOperation, TypeError, ValueError):
        return None, "Enter a valid numerical maximum mark."
    if marks <= 0 or marks > Decimal("9999.99"):
        return None, "Maximum marks must be greater than 0."
    return marks, None


def _parse_max_size_mb(raw_value):
    try:
        size = int(raw_value)
    except (TypeError, ValueError):
        return None, "Maximum file size must be a whole number (MB)."
    if size < 1 or size > 50:
        return None, "Maximum file size must be between 1 MB and 50 MB."
    return size, None


def _normalize_extensions(raw_value) -> str:
    if not raw_value:
        return "pdf,doc,docx,txt,zip"
    items = [
        ext.strip().lower().lstrip(".")
        for ext in str(raw_value).split(",")
        if ext.strip()
    ]
    cleaned = []
    for ext in items:
        if ext.isalnum() and ext not in cleaned:
            cleaned.append(ext)
    return ",".join(cleaned)


def _validate_reference_file(uploaded):
    ext = Path(uploaded.name).suffix.lower()
    if ext not in ALLOWED_REFERENCE_EXTENSIONS:
        allowed_list = ", ".join(sorted(e.lstrip(".").upper() for e in ALLOWED_REFERENCE_EXTENSIONS))
        return f"Unsupported reference file format. Allowed: {allowed_list}."
    if uploaded.size > MAX_REFERENCE_SIZE_BYTES:
        return "Reference file is too large. Maximum size is 15 MB."
    return None


def _can_view_assignment(user, assignment: Assignment) -> bool:
    if _can_manage_course(user, assignment.course):
        return True
    if user.role == User.Role.STUDENT:
        return Enrollment.objects.filter(course=assignment.course, student=user).exists()
    return False


def _delete_storage_file(file_field) -> None:
    if file_field and file_field.name:
        file_field.storage.delete(file_field.name)


@require_http_methods(["GET", "POST"])
@api_login_required
def assignments_view(request):
    """List assignments scoped by role (GET) or create an assignment (POST)."""
    user = request.user

    if request.method == "GET":
        qs = Assignment.objects.select_related("course").all()

        if user.role == User.Role.INSTRUCTOR:
            qs = qs.filter(Q(course__instructor=user) | Q(course__created_by=user))
        elif user.role == User.Role.STUDENT:
            enrolled_course_ids = Enrollment.objects.filter(student=user).values_list(
                "course_id", flat=True
            )
            qs = qs.filter(course_id__in=enrolled_course_ids)

        course_id = request.GET.get("course_id", "").strip()
        if course_id.isdigit():
            course = get_object_or_404(Course, pk=int(course_id))
            if user.role == User.Role.STUDENT:
                if not Enrollment.objects.filter(course=course, student=user).exists():
                    return JsonResponse(
                        {"error": "Enroll in this course to view its assignments."},
                        status=403,
                    )
            elif user.role == User.Role.INSTRUCTOR and not _can_manage_course(user, course):
                return JsonResponse(
                    {"error": "You do not have permission to view assignments for this course."},
                    status=403,
                )
            qs = qs.filter(course=course)

        q = request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(description__icontains=q)
                | Q(course__code__icontains=q)
                | Q(course__title__icontains=q)
            )

        if _parse_bool(request.GET.get("upcoming_only", "")):
            qs = qs.filter(deadline__gte=timezone.now())

        items = list(qs)
        return JsonResponse(
            {
                "assignments": [serialize_assignment(a) for a in items],
                "count": len(items),
            }
        )

    # POST — only admins and instructors can create assignments
    if user.role not in {User.Role.ADMIN, User.Role.INSTRUCTOR}:
        return JsonResponse(
            {"error": "Only instructors and administrators can create assignments."},
            status=403,
        )

    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.POST
        ref_file = request.FILES.get("reference_file")
    else:
        data, error_response = parse_json_body(request)
        if error_response:
            return error_response
        ref_file = None

    errors = {}

    raw_course_id = data.get("course_id")
    course = None
    if not str(raw_course_id or "").isdigit():
        errors["course_id"] = "Please select a valid course."
    else:
        course = Course.objects.filter(pk=int(raw_course_id)).first()
        if not course:
            errors["course_id"] = "Selected course was not found."
        elif not _can_manage_course(user, course):
            return JsonResponse(
                {"error": "You do not have permission to add assignments to this course."},
                status=403,
            )

    title = str(data.get("title", "")).strip()
    if not title:
        errors["title"] = "Assignment title is required."

    description = str(data.get("description", "")).strip()
    instructions = str(data.get("instructions", "")).strip()

    deadline, deadline_err = _parse_deadline(data.get("deadline"))
    if deadline_err:
        errors["deadline"] = deadline_err

    max_marks, marks_err = _parse_max_marks(data.get("max_marks", 100))
    if marks_err:
        errors["max_marks"] = marks_err

    max_size_mb, size_err = _parse_max_size_mb(data.get("max_file_size_mb", 10))
    if size_err:
        errors["max_file_size_mb"] = size_err

    allowed_extensions = _normalize_extensions(data.get("allowed_extensions", "pdf,doc,docx,txt,zip"))
    if not allowed_extensions:
        errors["allowed_extensions"] = "Provide at least one valid file extension (e.g. pdf, docx)."

    allow_late = _parse_bool(data.get("allow_late_submission", False))

    if ref_file:
        ref_err = _validate_reference_file(ref_file)
        if ref_err:
            errors["reference_file"] = ref_err

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    assignment = Assignment.objects.create(
        course=course,
        title=title,
        description=description,
        instructions=instructions,
        deadline=deadline,
        max_marks=max_marks,
        allowed_extensions=allowed_extensions,
        max_file_size_mb=max_size_mb,
        allow_late_submission=allow_late,
        reference_file=ref_file,
        reference_filename=Path(ref_file.name).name[:255] if ref_file else "",
        reference_file_size=ref_file.size if ref_file else 0,
        created_by=user,
    )

    notify_course_students(
        course,
        Notification.Type.ASSIGNMENT,
        "New assignment posted",
        f"{assignment.title} is available in {course.code}.",
        f"/assignments/{assignment.id}",
        f"assignment:{assignment.id}",
    )

    return JsonResponse(
        {
            "message": "Assignment created successfully.",
            "assignment": serialize_assignment(assignment),
        },
        status=201,
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
@api_login_required
def assignment_detail_view(request, assignment_id: int):
    """Retrieve, update, or delete a specific assignment."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    user = request.user

    if request.method == "GET":
        if not _can_view_assignment(user, assignment):
            return JsonResponse(
                {"error": "You do not have permission to view this assignment."},
                status=403,
            )
        return JsonResponse({"assignment": serialize_assignment(assignment)})

    if not _can_manage_course(user, assignment.course):
        return JsonResponse(
            {"error": "You do not have permission to modify this assignment."},
            status=403,
        )

    if request.method == "DELETE":
        title = assignment.title
        old_name = assignment.reference_file.name if assignment.reference_file else None
        storage = assignment.reference_file.storage if assignment.reference_file else None
        submission_files = [
            (file_field.storage, file_field.name)
            for item in Submission.objects.filter(assignment=assignment).only("file", "feedback_file")
            for file_field in (item.file, item.feedback_file)
            if file_field
        ]
        assignment.delete()
        if storage and old_name:
            storage.delete(old_name)
        for submission_storage, file_name in submission_files:
            submission_storage.delete(file_name)
        return JsonResponse({"message": f"Assignment '{title}' deleted."})

    # PUT / PATCH
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    errors = {}
    if "title" in data:
        title = str(data.get("title", "")).strip()
        if not title:
            errors["title"] = "Assignment title is required."
        else:
            assignment.title = title

    if "description" in data:
        assignment.description = str(data.get("description", "")).strip()

    if "instructions" in data:
        assignment.instructions = str(data.get("instructions", "")).strip()

    if "deadline" in data:
        deadline, deadline_err = _parse_deadline(data.get("deadline"))
        if deadline_err:
            errors["deadline"] = deadline_err
        else:
            assignment.deadline = deadline

    if "max_marks" in data:
        marks, marks_err = _parse_max_marks(data.get("max_marks"))
        if marks_err:
            errors["max_marks"] = marks_err
        else:
            assignment.max_marks = marks

    if "max_file_size_mb" in data:
        size_mb, size_err = _parse_max_size_mb(data.get("max_file_size_mb"))
        if size_err:
            errors["max_file_size_mb"] = size_err
        else:
            assignment.max_file_size_mb = size_mb

    if "allowed_extensions" in data:
        ext_str = _normalize_extensions(data.get("allowed_extensions"))
        if not ext_str:
            errors["allowed_extensions"] = "Provide at least one valid file extension."
        else:
            assignment.allowed_extensions = ext_str

    if "allow_late_submission" in data:
        assignment.allow_late_submission = _parse_bool(data.get("allow_late_submission"))

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    assignment.save()
    return JsonResponse(
        {
            "message": "Assignment updated successfully.",
            "assignment": serialize_assignment(assignment),
        }
    )


@require_http_methods(["POST", "DELETE"])
@api_login_required
def reference_file_view(request, assignment_id: int):
    """Upload/replace or remove an assignment's reference file."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    if not _can_manage_course(request.user, assignment.course):
        return JsonResponse(
            {"error": "You do not have permission to modify this reference file."},
            status=403,
        )

    if request.method == "DELETE":
        if assignment.reference_file:
            old_name = assignment.reference_file.name
            storage = assignment.reference_file.storage
            assignment.reference_file = None
            assignment.reference_filename = ""
            assignment.reference_file_size = 0
            assignment.save(update_fields=["reference_file", "reference_filename", "reference_file_size", "updated_at"])
            storage.delete(old_name)
        return JsonResponse(
            {
                "message": "Reference file removed.",
                "assignment": serialize_assignment(assignment),
            }
        )

    uploaded = request.FILES.get("reference_file")
    if not uploaded:
        return JsonResponse({"error": "Please select a reference file to upload."}, status=400)

    ref_err = _validate_reference_file(uploaded)
    if ref_err:
        return JsonResponse({"error": ref_err}, status=400)

    old_name = assignment.reference_file.name if assignment.reference_file else None
    storage = assignment.reference_file.storage if assignment.reference_file else None

    assignment.reference_file = uploaded
    assignment.reference_filename = Path(uploaded.name).name[:255]
    assignment.reference_file_size = uploaded.size
    assignment.save(update_fields=["reference_file", "reference_filename", "reference_file_size", "updated_at"])

    if storage and old_name and old_name != assignment.reference_file.name:
        storage.delete(old_name)

    return JsonResponse(
        {
            "message": "Reference file updated.",
            "assignment": serialize_assignment(assignment),
        }
    )


@require_GET
@api_login_required
def download_reference_file_view(request, assignment_id: int):
    """Serve an assignment's reference file to authorized users."""
    assignment = get_object_or_404(Assignment.objects.select_related("course"), pk=assignment_id)
    if not _can_view_assignment(request.user, assignment):
        return JsonResponse(
            {"error": "You do not have permission to download this reference file."},
            status=403,
        )

    if not assignment.reference_file:
        raise Http404("Reference file not found.")

    try:
        file_handle = assignment.reference_file.open("rb")
    except FileNotFoundError as exc:
        raise Http404("Reference file missing on server.") from exc

    filename = assignment.reference_filename or Path(assignment.reference_file.name).name
    content_type, _ = mimetypes.guess_type(filename)
    response = FileResponse(
        file_handle,
        as_attachment=True,
        filename=filename,
        content_type=content_type or "application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response
