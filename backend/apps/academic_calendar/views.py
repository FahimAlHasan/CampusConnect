"""Role-scoped academic calendar endpoints."""

from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.views.decorators.http import require_GET, require_http_methods

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.academic_calendar.serializers import serialize_assignment_deadline, serialize_event
from apps.assignments.models import Assignment
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required
from apps.courses.models import Course, Enrollment
from apps.courses.views import _can_manage_course
from apps.notifications.models import Notification
from apps.notifications.services import notify_course_students, notify_platform_users


def _can_manage_event(user, event):
    if user.role == User.Role.ADMIN:
        return True
    return bool(
        user.role == User.Role.INSTRUCTOR
        and event.course_id
        and _can_manage_course(user, event.course)
    )


def _parse_event_datetime(value):
    parsed = parse_datetime(str(value or "").strip())
    if parsed is None:
        return None
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
    return parsed


@require_http_methods(["GET", "POST"])
@api_login_required
def calendar_events_view(request):
    user = request.user

    if request.method == "GET":
        events = CalendarEvent.objects.select_related("course").all()
        assignments = Assignment.objects.select_related("course").all()
        if user.role == User.Role.STUDENT:
            enrolled_ids = Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
            events = events.filter(Q(course__isnull=True) | Q(course_id__in=enrolled_ids))
            assignments = assignments.filter(course_id__in=enrolled_ids)
        elif user.role == User.Role.INSTRUCTOR:
            managed_courses = Q(course__instructor=user) | Q(course__created_by=user)
            events = events.filter(Q(course__isnull=True) | managed_courses)
            assignments = assignments.filter(Q(course__instructor=user) | Q(course__created_by=user))

        event_items = [
            serialize_event(event, can_manage=_can_manage_event(user, event))
            for event in events
        ]
        event_items.extend(serialize_assignment_deadline(item) for item in assignments)
        event_items.sort(key=lambda item: (item["starts_at"], str(item["id"])))
        return JsonResponse({"events": event_items, "count": len(event_items)})

    if user.role not in {User.Role.ADMIN, User.Role.INSTRUCTOR}:
        return JsonResponse({"error": "Only instructors and administrators can create calendar events."}, status=403)

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    event_type = str(data.get("event_type", CalendarEvent.Type.OTHER)).strip().lower()
    starts_at = _parse_event_datetime(data.get("starts_at"))
    ends_at = _parse_event_datetime(data.get("ends_at"))
    course_id = data.get("course_id")

    errors = {}
    if not title:
        errors["title"] = "Event title is required."
    elif len(title) > 200:
        errors["title"] = "Event title must be 200 characters or fewer."
    if not starts_at:
        errors["starts_at"] = "Enter a valid start date and time."
    if not ends_at:
        errors["ends_at"] = "Enter a valid end date and time."
    elif starts_at and ends_at <= starts_at:
        errors["ends_at"] = "The end time must be after the start time."
    if event_type not in CalendarEvent.Type.values:
        errors["event_type"] = "Select a valid event type."

    course = None
    if course_id not in (None, ""):
        try:
            course = Course.objects.get(pk=int(course_id))
        except (Course.DoesNotExist, TypeError, ValueError):
            errors["course_id"] = "Select a valid course."
        else:
            if not _can_manage_course(user, course):
                return JsonResponse({"error": "You cannot manage events for this course."}, status=403)
    elif user.role == User.Role.INSTRUCTOR:
        errors["course_id"] = "Instructors must select a course for the event."

    if errors:
        return JsonResponse({"error": "Please fix the validation errors.", "errors": errors}, status=400)

    event = CalendarEvent.objects.create(
        course=course,
        title=title,
        description=description,
        event_type=event_type,
        starts_at=starts_at,
        ends_at=ends_at,
        created_by=user,
    )
    message = f"{event.title} is scheduled for {timezone.localtime(event.starts_at).strftime('%b %d, %Y %I:%M %p')}."
    if course:
        notify_course_students(
            course,
            Notification.Type.EVENT,
            f"New course event: {event.title}",
            message,
            "/calendar",
            f"calendar-event:{event.id}",
        )
    else:
        notify_platform_users(
            Notification.Type.EVENT,
            f"New university event: {event.title}",
            message,
            "/calendar",
            f"calendar-event:{event.id}",
        )

    return JsonResponse(
        {"message": "Calendar event created.", "event": serialize_event(event, can_manage=True)},
        status=201,
    )


@require_http_methods(["PATCH", "PUT", "DELETE"])
@api_login_required
def calendar_event_detail_view(request, event_id: int):
    event = get_object_or_404(CalendarEvent.objects.select_related("course"), pk=event_id)
    if not _can_manage_event(request.user, event):
        return JsonResponse({"error": "You do not have permission to manage this event."}, status=403)
    if request.method == "DELETE":
        event.delete()
        return JsonResponse({"message": "Calendar event deleted."})

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response
    title = str(data.get("title", event.title)).strip()
    description = str(data.get("description", event.description)).strip()
    event_type = str(data.get("event_type", event.event_type)).strip().lower()
    starts_at = _parse_event_datetime(data.get("starts_at", event.starts_at.isoformat()))
    ends_at = _parse_event_datetime(data.get("ends_at", event.ends_at.isoformat()))

    errors = {}
    if not title:
        errors["title"] = "Event title is required."
    elif len(title) > 200:
        errors["title"] = "Event title must be 200 characters or fewer."
    if not starts_at:
        errors["starts_at"] = "Enter a valid start date and time."
    if not ends_at:
        errors["ends_at"] = "Enter a valid end date and time."
    elif starts_at and ends_at <= starts_at:
        errors["ends_at"] = "The end time must be after the start time."
    if event_type not in CalendarEvent.Type.values:
        errors["event_type"] = "Select a valid event type."
    if errors:
        return JsonResponse({"error": "Please fix the validation errors.", "errors": errors}, status=400)

    event.title = title
    event.description = description
    event.event_type = event_type
    event.starts_at = starts_at
    event.ends_at = ends_at
    event.save()
    return JsonResponse({"message": "Calendar event updated.", "event": serialize_event(event, can_manage=True)})
