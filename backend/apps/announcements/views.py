"""Role-scoped announcement endpoints."""

from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_http_methods

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.announcements.serializers import serialize_announcement
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required
from apps.courses.models import Course, Enrollment
from apps.courses.views import _can_manage_course
from apps.notifications.models import Notification
from apps.notifications.services import notify_course_students, notify_platform_users


def _can_manage_announcement(user, announcement):
    if user.role == User.Role.ADMIN:
        return True
    return bool(
        user.role == User.Role.INSTRUCTOR
        and announcement.course_id
        and _can_manage_course(user, announcement.course)
    )


@require_http_methods(["GET", "POST"])
@api_login_required
def announcements_view(request):
    user = request.user

    if request.method == "GET":
        qs = Announcement.objects.select_related("course", "published_by")
        if user.role == User.Role.STUDENT:
            course_ids = Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
            qs = qs.filter(Q(course__isnull=True) | Q(course_id__in=course_ids))
        elif user.role == User.Role.INSTRUCTOR:
            qs = qs.filter(
                Q(course__isnull=True)
                | Q(course__instructor=user)
                | Q(course__created_by=user)
            )

        q = request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(content__icontains=q))

        items = [
            serialize_announcement(item, can_manage=_can_manage_announcement(user, item))
            for item in qs
        ]
        return JsonResponse({"announcements": items, "count": len(items)})

    if user.role not in {User.Role.ADMIN, User.Role.INSTRUCTOR}:
        return JsonResponse({"error": "Only administrators and instructors can publish announcements."}, status=403)

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response
    title = str(data.get("title", "")).strip()
    content = str(data.get("content", "")).strip()
    course_id = data.get("course_id")

    errors = {}
    if not title:
        errors["title"] = "Announcement title is required."
    elif len(title) > 200:
        errors["title"] = "Announcement title must be 200 characters or fewer."
    if not content:
        errors["content"] = "Announcement content is required."

    course = None
    if course_id not in (None, ""):
        try:
            course = Course.objects.get(pk=int(course_id))
        except (Course.DoesNotExist, TypeError, ValueError):
            errors["course_id"] = "Select a valid course."
        else:
            if not _can_manage_course(user, course):
                return JsonResponse({"error": "You cannot publish announcements for this course."}, status=403)
    elif user.role == User.Role.INSTRUCTOR:
        errors["course_id"] = "Instructors must select a course for their announcement."

    if errors:
        return JsonResponse({"error": "Please fix the validation errors.", "errors": errors}, status=400)

    announcement = Announcement.objects.create(
        course=course,
        title=title,
        content=content,
        published_by=user,
    )
    notification_message = f"{announcement.title} was posted."
    notification_key = f"announcement:{announcement.id}"
    if course:
        notify_course_students(
            course,
            Notification.Type.ANNOUNCEMENT,
            announcement.title,
            notification_message,
            "/announcements",
            notification_key,
        )
    else:
        notify_platform_users(
            Notification.Type.ANNOUNCEMENT,
            announcement.title,
            notification_message,
            "/announcements",
            notification_key,
        )
    return JsonResponse(
        {
            "message": "Announcement published.",
            "announcement": serialize_announcement(announcement, can_manage=True),
        },
        status=201,
    )


@require_http_methods(["PATCH", "PUT", "DELETE"])
@api_login_required
def announcement_detail_view(request, announcement_id: int):
    announcement = get_object_or_404(
        Announcement.objects.select_related("course", "published_by"),
        pk=announcement_id,
    )
    if not _can_manage_announcement(request.user, announcement):
        return JsonResponse({"error": "You do not have permission to modify this announcement."}, status=403)

    if request.method == "DELETE":
        announcement.delete()
        return JsonResponse({"message": "Announcement deleted."})

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response
    title = str(data.get("title", announcement.title)).strip()
    content = str(data.get("content", announcement.content)).strip()
    errors = {}
    if not title:
        errors["title"] = "Announcement title is required."
    elif len(title) > 200:
        errors["title"] = "Announcement title must be 200 characters or fewer."
    if not content:
        errors["content"] = "Announcement content is required."
    if errors:
        return JsonResponse({"error": "Please fix the validation errors.", "errors": errors}, status=400)

    announcement.title = title
    announcement.content = content
    announcement.save(update_fields=["title", "content", "updated_at"])
    return JsonResponse(
        {
            "message": "Announcement updated.",
            "announcement": serialize_announcement(announcement, can_manage=True),
        }
    )
