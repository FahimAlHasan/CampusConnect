"""Role-scoped academic analytics built from assignments and submissions."""

from django.db.models import Q
from django.http import JsonResponse
from django.views.decorators.http import require_GET

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.core.permissions import api_login_required
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


def _percentage(marks, maximum):
    if marks is None or not maximum:
        return None
    return round(float(marks) * 100 / float(maximum), 1)


def _student_analytics(user):
    courses = list(
        Course.objects.filter(enrollments__student=user)
        .distinct()
        .order_by("code")
    )
    course_ids = [course.id for course in courses]
    assignments = list(
        Assignment.objects.filter(course_id__in=course_ids)
        .select_related("course")
        .order_by("deadline")
    )
    submissions = list(
        Submission.objects.filter(student=user, assignment__course_id__in=course_ids)
        .select_related("assignment", "assignment__course")
        .order_by("-submitted_at")
    )
    submitted_by_assignment = {item.assignment_id: item for item in submissions}
    graded = [item for item in submissions if item.marks is not None]
    graded_percentages = [_percentage(item.marks, item.assignment.max_marks) for item in graded]

    course_rows = []
    for course in courses:
        course_assignments = [item for item in assignments if item.course_id == course.id]
        course_submissions = [
            item for item in submissions if item.assignment.course_id == course.id
        ]
        course_grades = [item for item in course_submissions if item.marks is not None]
        course_percentages = [
            _percentage(item.marks, item.assignment.max_marks) for item in course_grades
        ]
        course_rows.append(
            {
                "course_id": course.id,
                "course_code": course.code,
                "course_title": course.title,
                "assignment_count": len(course_assignments),
                "submitted_count": len(course_submissions),
                "graded_count": len(course_grades),
                "average_percentage": round(sum(course_percentages) / len(course_percentages), 1)
                if course_percentages
                else None,
            }
        )

    recent_grades = [
        {
            "assignment_id": item.assignment_id,
            "assignment_title": item.assignment.title,
            "course_code": item.assignment.course.code,
            "marks": str(item.marks),
            "max_marks": str(item.assignment.max_marks),
            "percentage": _percentage(item.marks, item.assignment.max_marks),
            "graded_at": item.graded_at.isoformat() if item.graded_at else None,
        }
        for item in graded[:10]
    ]
    total_assignments = len(assignments)
    submitted_count = len(submitted_by_assignment)
    return {
        "role": "student",
        "summary": {
            "course_count": len(courses),
            "assignment_count": total_assignments,
            "submitted_count": submitted_count,
            "graded_count": len(graded),
            "completion_percentage": round(submitted_count * 100 / total_assignments, 1)
            if total_assignments
            else 0,
            "average_percentage": round(sum(graded_percentages) / len(graded_percentages), 1)
            if graded_percentages
            else None,
        },
        "courses": course_rows,
        "recent_grades": recent_grades,
    }


def _instructor_analytics(user):
    courses = list(
        Course.objects.filter(Q(instructor=user) | Q(created_by=user))
        .distinct()
        .order_by("code")
    )
    course_rows = []
    all_expected = all_submitted = 0
    all_student_ids = set()
    all_pending_submissions = 0

    for course in courses:
        assignments = list(Assignment.objects.filter(course=course))
        assignment_ids = [item.id for item in assignments]
        students = list(
            User.objects.filter(enrollments__course=course, role=User.Role.STUDENT)
            .distinct()
            .order_by("first_name", "last_name", "username")
        )
        all_student_ids.update(student.id for student in students)
        submissions = list(
            Submission.objects.filter(assignment_id__in=assignment_ids)
            .select_related("student", "assignment")
        )
        graded = [item for item in submissions if item.marks is not None]
        pending_submissions = sum(1 for item in submissions if item.marks is None)
        all_pending_submissions += pending_submissions
        percentages = [_percentage(item.marks, item.assignment.max_marks) for item in graded]
        expected = len(assignments) * len(students)
        all_expected += expected
        all_submitted += len(submissions)

        by_student = {student.id: [] for student in students}
        for submission in submissions:
            by_student.setdefault(submission.student_id, []).append(submission)
        student_rows = []
        for student in students:
            student_submissions = by_student.get(student.id, [])
            student_grades = [item for item in student_submissions if item.marks is not None]
            student_percentages = [
                _percentage(item.marks, item.assignment.max_marks) for item in student_grades
            ]
            student_rows.append(
                {
                    "student_id": student.id,
                    "student_name": student.get_full_name().strip() or student.username,
                    "student_code": student.student_id or "",
                    "submitted_count": len(student_submissions),
                    "assignment_count": len(assignments),
                    "graded_count": len(student_grades),
                    "average_percentage": round(sum(student_percentages) / len(student_percentages), 1)
                    if student_percentages
                    else None,
                }
            )

        course_rows.append(
            {
                "course_id": course.id,
                "course_code": course.code,
                "course_title": course.title,
                "student_count": len(students),
                "assignment_count": len(assignments),
                "submission_count": len(submissions),
                "pending_submission_count": pending_submissions,
                "expected_submissions": expected,
                "completion_percentage": round(len(submissions) * 100 / expected, 1)
                if expected
                else 0,
                "graded_count": len(graded),
                "average_percentage": round(sum(percentages) / len(percentages), 1)
                if percentages
                else None,
                "highest_percentage": max(percentages) if percentages else None,
                "lowest_percentage": min(percentages) if percentages else None,
                "students": student_rows,
            }
        )

    return {
        "role": "instructor",
        "summary": {
            "course_count": len(courses),
            "student_count": len(all_student_ids),
            "assignment_count": sum(course["assignment_count"] for course in course_rows),
            "submission_count": all_submitted,
            "pending_submission_count": all_pending_submissions,
            "expected_submissions": all_expected,
            "completion_percentage": round(all_submitted * 100 / all_expected, 1)
            if all_expected
            else 0,
        },
        "courses": course_rows,
    }


def _admin_analytics():
    role_counts = {
        role: User.objects.filter(role=role).count()
        for role in (User.Role.STUDENT, User.Role.INSTRUCTOR, User.Role.ADMIN)
    }
    assignment_count = Assignment.objects.count()
    submission_count = Submission.objects.count()
    graded_count = Submission.objects.filter(marks__isnull=False).count()
    return {
        "role": "admin",
        "summary": {
            "users_total": sum(role_counts.values()),
            "active_users": User.objects.filter(is_active=True).count(),
            "students": role_counts[User.Role.STUDENT],
            "instructors": role_counts[User.Role.INSTRUCTOR],
            "administrators": role_counts[User.Role.ADMIN],
            "courses_total": Course.objects.count(),
            "active_courses": Course.objects.filter(is_active=True).count(),
            "assignments": assignment_count,
            "submissions": submission_count,
            "graded_submissions": graded_count,
            "grading_percentage": round(graded_count * 100 / submission_count, 1)
            if submission_count
            else 0,
            "announcements": Announcement.objects.count(),
            "calendar_events": CalendarEvent.objects.count(),
            "notifications": Notification.objects.count(),
        },
    }


@require_GET
@api_login_required
def analytics_view(request):
    user = request.user
    if user.role == User.Role.STUDENT:
        data = _student_analytics(user)
    elif user.role == User.Role.INSTRUCTOR:
        data = _instructor_analytics(user)
    else:
        data = _admin_analytics()
    return JsonResponse(data)
