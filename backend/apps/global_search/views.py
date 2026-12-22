"""Role-scoped global search across academic records and course materials."""

from django.db.models import Q
from django.http import JsonResponse
from django.views.decorators.http import require_GET

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment
from apps.core.permissions import api_login_required
from apps.courses.models import Course, CourseMaterial, Enrollment

MAX_RESULTS_PER_TYPE = 8
MAX_QUERY_LENGTH = 100


def _snippet(text, query, limit=180):
    text = " ".join((text or "").split())
    if len(text) <= limit:
        return text
    position = text.casefold().find(query.casefold())
    start = max(0, position - 45) if position >= 0 else 0
    excerpt = text[start : start + limit]
    return ("…" if start else "") + excerpt + ("…" if start + limit < len(text) else "")


def _result(kind, item_id, title, detail, url, course_code=""):
    return {
        "type": kind,
        "id": item_id,
        "title": title,
        "detail": detail,
        "url": url,
        "course_code": course_code,
    }


@require_GET
@api_login_required
def global_search_view(request):
    query = request.GET.get("q", "").strip()
    if len(query) < 2:
        return JsonResponse({"error": "Enter at least 2 characters to search."}, status=400)
    if len(query) > MAX_QUERY_LENGTH:
        return JsonResponse(
            {"error": f"Search terms must be {MAX_QUERY_LENGTH} characters or fewer."}, status=400
        )

    user = request.user
    if user.role == User.Role.STUDENT:
        visible_courses = Course.objects.filter(is_active=True)
        enrolled_course_ids = Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
        assignments = Assignment.objects.filter(course_id__in=enrolled_course_ids)
        announcements = Announcement.objects.filter(
            Q(course__isnull=True) | Q(course_id__in=enrolled_course_ids)
        )
        materials = CourseMaterial.objects.filter(course_id__in=enrolled_course_ids)
    elif user.role == User.Role.INSTRUCTOR:
        visible_courses = Course.objects.filter(Q(instructor=user) | Q(created_by=user))
        assignments = Assignment.objects.filter(
            Q(course__instructor=user) | Q(course__created_by=user)
        )
        announcements = Announcement.objects.filter(
            Q(course__isnull=True) | Q(course__instructor=user) | Q(course__created_by=user)
        )
        materials = CourseMaterial.objects.filter(
            Q(course__instructor=user) | Q(course__created_by=user)
        )
    else:
        visible_courses = Course.objects.all()
        assignments = Assignment.objects.all()
        announcements = Announcement.objects.all()
        materials = CourseMaterial.objects.all()

    course_matches = (
        visible_courses.filter(
            Q(code__icontains=query)
            | Q(title__icontains=query)
            | Q(description__icontains=query)
        )
        .order_by("code")[:MAX_RESULTS_PER_TYPE]
    )
    assignment_matches = (
        assignments.filter(
            Q(title__icontains=query)
            | Q(description__icontains=query)
            | Q(instructions__icontains=query)
            | Q(course__code__icontains=query)
            | Q(course__title__icontains=query)
        )
        .select_related("course")
        .order_by("course__code", "deadline")[:MAX_RESULTS_PER_TYPE]
    )
    announcement_matches = (
        announcements.filter(Q(title__icontains=query) | Q(content__icontains=query))
        .select_related("course")
        .order_by("-published_at")[:MAX_RESULTS_PER_TYPE]
    )
    material_matches = (
        materials.filter(
            Q(title__icontains=query)
            | Q(description__icontains=query)
            | Q(original_filename__icontains=query)
        )
        .select_related("course")
        .order_by("course__code", "title")[:MAX_RESULTS_PER_TYPE]
    )

    results = {
        "courses": [
            _result("course", course.id, course.title, course.code, f"/courses/{course.id}", course.code)
            for course in course_matches
        ],
        "assignments": [
            _result(
                "assignment", item.id, item.title, _snippet(item.description or item.instructions, query),
                f"/assignments/{item.id}", item.course.code,
            )
            for item in assignment_matches
        ],
        "announcements": [
            _result(
                "announcement", item.id, item.title, _snippet(item.content, query),
                "/announcements", item.course.code if item.course_id else "University-wide",
            )
            for item in announcement_matches
        ],
        "materials": [
            _result(
                "material", item.id, item.title,
                _snippet(item.description or item.original_filename, query),
                f"/courses/{item.course_id}", item.course.code,
            )
            for item in material_matches
        ],
    }
    return JsonResponse({"query": query, "results": results, "count": sum(map(len, results.values()))})
