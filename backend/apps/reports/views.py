import csv

from django.db.models import Q
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.academic_calendar.models import CalendarEvent
from apps.core.permissions import api_login_required
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


HEADERS = [
    "Report Section",
    "Course Code",
    "Course Title",
    "Student",
    "Assignment",
    "Submitted",
    "Graded",
    "Marks",
    "Maximum Marks",
    "Percentage",
    "Metric",
    "Value",
]


def _safe_cell(value):
    """Prevent spreadsheet software from evaluating exported values as formulas."""
    text = "" if value is None else str(value)
    if text.lstrip(" \t\r\n").startswith(("=", "+", "-", "@")):
        return "'" + text
    return text


def _student_rows(user):
    rows = []
    courses = Course.objects.filter(enrollments__student=user).distinct().order_by("code")
    for course in courses:
        assignments = Assignment.objects.filter(course=course).order_by("deadline")
        submissions = {
            item.assignment_id: item
            for item in Submission.objects.filter(
                student=user, assignment__course=course
            ).select_related("assignment")
        }
        rows.append(["Course summary", course.code, course.title, user.get_full_name() or user.username,
                     "", "", "", "", "", "", "Assignments", assignments.count()])
        for assignment in assignments:
            submission = submissions.get(assignment.id)
            marks = submission.marks if submission else ""
            maximum = assignment.max_marks
            percentage = round(float(marks) * 100 / float(maximum), 1) if marks is not None and maximum else ""
            rows.append([
                "Assignment", course.code, course.title, user.get_full_name() or user.username,
                assignment.title, "Yes" if submission else "No",
                "Yes" if submission and submission.marks is not None else "No",
                marks, maximum, percentage, "Status", "Submitted" if submission else "Not submitted",
            ])
    return rows


def _instructor_rows(user):
    rows = []
    courses = Course.objects.filter(Q(instructor=user) | Q(created_by=user)).distinct().order_by("code")
    for course in courses:
        assignments = list(Assignment.objects.filter(course=course))
        students = User.objects.filter(
            enrollments__course=course, role=User.Role.STUDENT
        ).distinct().order_by("username")
        submissions = Submission.objects.filter(
            assignment__course=course
        ).select_related("student", "assignment")
        expected = len(assignments) * students.count()
        rows.append(["Course summary", course.code, course.title, "", "", "", "", "", "", "",
                     "Submission completion", f"{submissions.count()} / {expected}"])
        for submission in submissions:
            percentage = round(float(submission.marks) * 100 / float(submission.assignment.max_marks), 1) if submission.marks is not None and submission.assignment.max_marks else ""
            rows.append([
                "Student performance", course.code, course.title,
                submission.student.get_full_name() or submission.student.username,
                submission.assignment.title, "Yes", "Yes" if submission.marks is not None else "No",
                submission.marks if submission.marks is not None else "",
                submission.assignment.max_marks, percentage, "", "",
            ])
    return rows


def _admin_rows():
    students = User.objects.filter(role=User.Role.STUDENT).count()
    instructors = User.objects.filter(role=User.Role.INSTRUCTOR).count()
    administrators = User.objects.filter(role=User.Role.ADMIN).count()
    submission_count = Submission.objects.count()
    graded_count = Submission.objects.filter(marks__isnull=False).count()
    metrics = [
        ("Users", "Total", User.objects.count()),
        ("Users", "Active", User.objects.filter(is_active=True).count()),
        ("Users", "Students", students),
        ("Users", "Instructors", instructors),
        ("Users", "Administrators", administrators),
        ("Courses", "Total", Course.objects.count()),
        ("Courses", "Active", Course.objects.filter(is_active=True).count()),
        ("Assignments", "Total", Assignment.objects.count()),
        ("Submissions", "Total", submission_count),
        ("Submissions", "Graded", graded_count),
        ("Announcements", "Total", Announcement.objects.count()),
        ("Calendar events", "Total", CalendarEvent.objects.count()),
        ("Notifications", "Total", Notification.objects.count()),
    ]
    return [[section, "", "", "", "", "", "", "", "", "", metric, value]
            for section, metric, value in metrics]


@require_GET
@api_login_required
def export_report(request):
    if request.GET.get("format", "csv").lower() != "csv":
        return JsonResponse({"error": "Only CSV export is available from this endpoint."}, status=400)

    user = request.user
    if user.role == User.Role.STUDENT:
        rows = _student_rows(user)
        label = "student"
    elif user.role == User.Role.INSTRUCTOR:
        rows = _instructor_rows(user)
        label = "instructor"
    else:
        rows = _admin_rows()
        label = "platform"

    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response.write("\ufeff")
    writer = csv.writer(response)
    writer.writerow(HEADERS)
    writer.writerows([_safe_cell(value) for value in row] for row in rows)
    response["Content-Disposition"] = (
        f'attachment; filename="campusconnect-{label}-report-{timezone.localdate().isoformat()}.csv"'
    )
    return response
