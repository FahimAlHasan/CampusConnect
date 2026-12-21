"""Course enrollment and enrollment-code management JSON views."""

from django.db import IntegrityError
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from apps.accounts.models import User
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required, role_required
from apps.courses.models import Course, Enrollment, generate_enrollment_code
from apps.courses.serializers import serialize_course, serialize_enrollment
from apps.courses.views import _can_manage_course


@require_POST
@role_required(User.Role.STUDENT)
def enroll_by_code_view(request):
    """Allow a student to self-enroll in an active course using its enrollment code."""
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    code = str(data.get("enrollment_code", "")).strip().upper()
    if not code:
        return JsonResponse({"error": "Enrollment code is required."}, status=400)

    course = Course.objects.select_related("instructor").filter(enrollment_code__iexact=code).first()
    if course is None:
        return JsonResponse({"error": "Invalid enrollment code. Please check and try again."}, status=404)

    if not course.is_active:
        return JsonResponse({"error": "This course is currently inactive and closed for enrollment."}, status=400)

    if Enrollment.objects.filter(course=course, student=request.user).exists():
        return JsonResponse({"error": f"You are already enrolled in {course.code}."}, status=400)

    try:
        enrollment = Enrollment.objects.create(
            course=course,
            student=request.user,
            method=Enrollment.Method.CODE,
        )
    except IntegrityError:
        return JsonResponse({"error": f"You are already enrolled in {course.code}."}, status=400)

    return JsonResponse(
        {
            "message": f"Successfully enrolled in {course.code} — {course.title}.",
            "course": serialize_course(course, include_enrollment_code=False, is_enrolled=True),
            "enrollment": serialize_enrollment(enrollment),
        },
        status=201,
    )


@require_POST
@api_login_required
def regenerate_enrollment_code_view(request, course_id: int):
    """Regenerate a course's unique enrollment code (admin or managing instructor)."""
    course = get_object_or_404(Course, pk=course_id)
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to regenerate this enrollment code."},
            status=403,
        )

    old_code = course.enrollment_code
    new_code = generate_enrollment_code()
    while new_code == old_code or Course.objects.filter(enrollment_code=new_code).exists():
        new_code = generate_enrollment_code()

    course.enrollment_code = new_code
    course.save(update_fields=["enrollment_code", "updated_at"])

    return JsonResponse(
        {
            "message": "Enrollment code regenerated successfully.",
            "enrollment_code": course.enrollment_code,
        }
    )


@require_http_methods(["GET", "POST"])
@api_login_required
def course_students_view(request, course_id: int):
    """List enrolled students (GET) or manually enroll a student (POST) in a course."""
    course = get_object_or_404(Course, pk=course_id)
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to manage students in this course."},
            status=403,
        )

    if request.method == "GET":
        enrollments = (
            Enrollment.objects.filter(course=course)
            .select_related("student")
            .order_by("-enrolled_at")
        )
        return JsonResponse(
            {
                "students": [serialize_enrollment(e) for e in enrollments],
                "count": enrollments.count(),
            }
        )

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    student = None
    raw_student_id = data.get("student_id")
    identifier = str(data.get("identifier", "")).strip()

    if raw_student_id not in (None, ""):
        try:
            pk = int(raw_student_id)
        except (TypeError, ValueError):
            return JsonResponse({"error": "Invalid student selection."}, status=400)
        student = User.objects.filter(pk=pk, role=User.Role.STUDENT, is_active=True).first()
    elif identifier:
        student = User.objects.filter(
            Q(email__iexact=identifier)
            | Q(username__iexact=identifier)
            | Q(student_id__iexact=identifier),
            role=User.Role.STUDENT,
            is_active=True,
        ).first()
    else:
        return JsonResponse({"error": "Select a student or enter an email/username/ID."}, status=400)

    if student is None:
        return JsonResponse({"error": "Active student account not found."}, status=404)

    if Enrollment.objects.filter(course=course, student=student).exists():
        return JsonResponse({"error": "This student is already enrolled in the course."}, status=400)

    method = (
        Enrollment.Method.ADMIN
        if request.user.role == User.Role.ADMIN
        else Enrollment.Method.INSTRUCTOR
    )
    try:
        enrollment = Enrollment.objects.create(course=course, student=student, method=method)
    except IntegrityError:
        return JsonResponse({"error": "This student is already enrolled in the course."}, status=400)

    return JsonResponse(
        {
            "message": f"{student.get_full_name() or student.username} has been enrolled.",
            "enrollment": serialize_enrollment(enrollment),
        },
        status=201,
    )


@require_http_methods(["DELETE"])
@api_login_required
def remove_course_student_view(request, course_id: int, student_id: int):
    """Remove a student's enrollment from a course (admin or managing instructor)."""
    course = get_object_or_404(Course, pk=course_id)
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to remove students from this course."},
            status=403,
        )

    enrollment = get_object_or_404(Enrollment, course=course, student_id=student_id)
    student_name = enrollment.student.get_full_name() or enrollment.student.username
    enrollment.delete()

    return JsonResponse({"message": f"{student_name} has been removed from {course.code}."})


@require_GET
@api_login_required
def available_students_view(request):
    """Search active students not yet enrolled in a given course (for instructor/admin modals)."""
    course_id = request.GET.get("course_id", "").strip()
    if not course_id.isdigit():
        return JsonResponse({"error": "Valid course_id is required."}, status=400)

    course = get_object_or_404(Course, pk=int(course_id))
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to view students for this course."},
            status=403,
        )

    enrolled_ids = Enrollment.objects.filter(course=course).values_list("student_id", flat=True)
    qs = User.objects.filter(role=User.Role.STUDENT, is_active=True).exclude(id__in=enrolled_ids)

    q = request.GET.get("q", "").strip()
    if q:
        qs = qs.filter(
            Q(username__icontains=q)
            | Q(email__icontains=q)
            | Q(first_name__icontains=q)
            | Q(last_name__icontains=q)
            | Q(student_id__icontains=q)
        )

    students = qs.order_by("first_name", "last_name", "username")[:25]
    return JsonResponse(
        {
            "students": [
                {
                    "id": s.id,
                    "username": s.username,
                    "full_name": s.get_full_name().strip() or s.username,
                    "email": s.email,
                    "student_code": s.student_id or "",
                    "department": s.department,
                }
                for s in students
            ]
        }
    )
