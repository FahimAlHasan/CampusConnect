"""Course management and instructor assignment JSON views."""

from datetime import date

from django.db.models import Count, Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_GET, require_http_methods

from apps.accounts.models import User
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required, role_required
from apps.courses.models import Course, Enrollment
from apps.courses.serializers import serialize_course, serialize_instructor_brief


def _parse_date(value):
    text = str(value).strip() if value is not None else ""
    if not text:
        return None, None
    try:
        return date.fromisoformat(text), None
    except ValueError:
        return None, "Enter a valid date (YYYY-MM-DD)."


def _parse_bool(value):
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "on"}:
        return True
    if text in {"0", "false", "no", "off"}:
        return False
    return None


def _can_manage_course(user, course: Course) -> bool:
    """Admins manage all courses; instructors manage courses assigned to or created by them."""
    if user.role == User.Role.ADMIN:
        return True
    if user.role == User.Role.INSTRUCTOR:
        return course.instructor_id == user.id or course.created_by_id == user.id
    return False


def _validate_instructor_id(raw_value):
    if raw_value in (None, ""):
        return None, None
    try:
        instructor_id = int(raw_value)
    except (TypeError, ValueError):
        return None, "Invalid instructor selection."

    instructor = User.objects.filter(
        pk=instructor_id,
        role=User.Role.INSTRUCTOR,
        approval_status=User.ApprovalStatus.APPROVED,
        is_active=True,
    ).first()
    if instructor is None:
        return None, "Selected instructor must be an active, approved instructor."
    return instructor, None


@require_GET
@role_required(User.Role.ADMIN)
def instructors_list_view(request):
    """Return active, approved instructors for course assignment dropdowns."""
    instructors = User.objects.filter(
        role=User.Role.INSTRUCTOR,
        approval_status=User.ApprovalStatus.APPROVED,
        is_active=True,
    ).order_by("first_name", "last_name", "username")
    return JsonResponse(
        {"instructors": [serialize_instructor_brief(u) for u in instructors]}
    )


@require_http_methods(["GET", "POST"])
@api_login_required
def courses_view(request):
    """List courses scoped by role (GET) or create a course (POST: admin/instructor)."""
    user = request.user

    if request.method == "GET":
        qs = Course.objects.select_related("instructor").annotate(
            enrolled_total=Count("enrollments")
        )

        enrolled_ids = set()
        if user.role == User.Role.INSTRUCTOR:
            qs = qs.filter(Q(instructor=user) | Q(created_by=user))
        elif user.role == User.Role.STUDENT:
            qs = qs.filter(is_active=True)
            enrolled_ids = set(
                Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
            )
            if _parse_bool(request.GET.get("enrolled_only", "")) is True:
                qs = qs.filter(id__in=enrolled_ids)

        q = request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(code__icontains=q)
                | Q(description__icontains=q)
                | Q(semester__icontains=q)
            )

        semester = request.GET.get("semester", "").strip()
        if semester:
            qs = qs.filter(semester__iexact=semester)

        academic_year = request.GET.get("academic_year", "").strip()
        if academic_year:
            qs = qs.filter(academic_year__iexact=academic_year)

        if user.role in {User.Role.ADMIN, User.Role.INSTRUCTOR}:
            is_active_param = request.GET.get("is_active", "").strip()
            if is_active_param != "":
                parsed_active = _parse_bool(is_active_param)
                if parsed_active is not None:
                    qs = qs.filter(is_active=parsed_active)

        if user.role == User.Role.ADMIN:
            instructor_param = request.GET.get("instructor_id", "").strip()
            if instructor_param.isdigit():
                qs = qs.filter(instructor_id=int(instructor_param))

        include_code = user.role in {User.Role.ADMIN, User.Role.INSTRUCTOR}
        course_list = list(qs)
        return JsonResponse(
            {
                "courses": [
                    serialize_course(
                        c,
                        include_enrollment_code=include_code,
                        enrolled_count=c.enrolled_total,
                        is_enrolled=(c.id in enrolled_ids) if user.role == User.Role.STUDENT else None,
                    )
                    for c in course_list
                ],
                "count": len(course_list),
            }
        )

    # POST — only admins and instructors may create courses
    if user.role not in {User.Role.ADMIN, User.Role.INSTRUCTOR}:
        return JsonResponse(
            {"error": "Only instructors and administrators can create courses."},
            status=403,
        )

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    title = str(data.get("title", "")).strip()
    code = str(data.get("code", "")).strip().upper()
    description = str(data.get("description", "")).strip()
    semester = str(data.get("semester", "")).strip()
    academic_year = str(data.get("academic_year", "")).strip()
    is_active = True if "is_active" not in data else bool(_parse_bool(data.get("is_active")))

    errors = {}
    if not title:
        errors["title"] = "Course title is required."
    if not code:
        errors["code"] = "Course code is required."
    elif Course.objects.filter(code__iexact=code).exists():
        errors["code"] = "A course with this code already exists."
    if not semester:
        errors["semester"] = "Semester is required."
    if not academic_year:
        errors["academic_year"] = "Academic year is required."

    start_date, start_err = _parse_date(data.get("start_date"))
    if start_err:
        errors["start_date"] = start_err

    end_date, end_err = _parse_date(data.get("end_date"))
    if end_err:
        errors["end_date"] = end_err

    if start_date and end_date and end_date < start_date:
        errors["end_date"] = "End date cannot be earlier than start date."

    if user.role == User.Role.ADMIN:
        instructor, inst_err = _validate_instructor_id(data.get("instructor_id"))
        if inst_err:
            errors["instructor_id"] = inst_err
    else:
        instructor = user

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    course = Course.objects.create(
        title=title,
        code=code,
        description=description,
        instructor=instructor,
        created_by=user,
        semester=semester,
        academic_year=academic_year,
        start_date=start_date,
        end_date=end_date,
        is_active=is_active,
    )

    return JsonResponse(
        {
            "message": "Course created successfully.",
            "course": serialize_course(course, include_enrollment_code=True),
        },
        status=201,
    )


@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
@api_login_required
def course_detail_view(request, course_id: int):
    """Retrieve, update, or delete a specific course with strict role & ownership checks."""
    user = request.user
    course = get_object_or_404(Course.objects.select_related("instructor"), pk=course_id)
    can_manage = _can_manage_course(user, course)

    if request.method == "GET":
        if user.role == User.Role.STUDENT and not course.is_active:
            return JsonResponse({"error": "Course not found."}, status=404)
        if user.role == User.Role.INSTRUCTOR and not can_manage:
            return JsonResponse(
                {"error": "You do not have permission to view this course."},
                status=403,
            )
        is_enrolled = (
            Enrollment.objects.filter(course=course, student=user).exists()
            if user.role == User.Role.STUDENT
            else None
        )
        return JsonResponse(
            {
                "course": serialize_course(
                    course,
                    include_enrollment_code=can_manage,
                    is_enrolled=is_enrolled,
                )
            }
        )

    if not can_manage:
        return JsonResponse(
            {"error": "You do not have permission to modify this course."},
            status=403,
        )

    if request.method == "DELETE":
        course_code = course.code
        course.delete()
        return JsonResponse({"message": f"Course {course_code} deleted."})

    # PUT / PATCH
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    errors = {}

    if "title" in data:
        title = str(data.get("title", "")).strip()
        if not title:
            errors["title"] = "Course title is required."
        else:
            course.title = title

    if "code" in data:
        code = str(data.get("code", "")).strip().upper()
        if not code:
            errors["code"] = "Course code is required."
        elif Course.objects.filter(code__iexact=code).exclude(pk=course.pk).exists():
            errors["code"] = "A course with this code already exists."
        else:
            course.code = code

    if "description" in data:
        course.description = str(data.get("description", "")).strip()

    if "semester" in data:
        semester = str(data.get("semester", "")).strip()
        if not semester:
            errors["semester"] = "Semester is required."
        else:
            course.semester = semester

    if "academic_year" in data:
        year = str(data.get("academic_year", "")).strip()
        if not year:
            errors["academic_year"] = "Academic year is required."
        else:
            course.academic_year = year

    if "start_date" in data:
        start_date, start_err = _parse_date(data.get("start_date"))
        if start_err:
            errors["start_date"] = start_err
        else:
            course.start_date = start_date

    if "end_date" in data:
        end_date, end_err = _parse_date(data.get("end_date"))
        if end_err:
            errors["end_date"] = end_err
        else:
            course.end_date = end_date

    if course.start_date and course.end_date and course.end_date < course.start_date:
        errors["end_date"] = "End date cannot be earlier than start date."

    if "is_active" in data:
        parsed_active = _parse_bool(data.get("is_active"))
        if parsed_active is None:
            errors["is_active"] = "Invalid active status value."
        else:
            course.is_active = parsed_active

    # Only admins can assign or change the course instructor
    if user.role == User.Role.ADMIN and "instructor_id" in data:
        instructor, inst_err = _validate_instructor_id(data.get("instructor_id"))
        if inst_err:
            errors["instructor_id"] = inst_err
        else:
            course.instructor = instructor

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    course.save()
    return JsonResponse(
        {
            "message": "Course updated successfully.",
            "course": serialize_course(course, include_enrollment_code=True),
        }
    )
