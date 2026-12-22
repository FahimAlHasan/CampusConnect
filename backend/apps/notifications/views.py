"""Authenticated notification inbox and read-state endpoints."""

from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required
from apps.notifications.models import Notification
from apps.notifications.serializers import serialize_notification
from apps.notifications.services import create_upcoming_deadline_notifications


@require_GET
@api_login_required
def notifications_list_view(request):
    user = request.user
    create_upcoming_deadline_notifications(user)
    qs = Notification.objects.filter(recipient=user)
    unread_count = qs.filter(read_at__isnull=True).count()

    unread_only = request.GET.get("unread_only", "").strip().lower() in {"1", "true", "yes"}
    if unread_only:
        qs = qs.filter(read_at__isnull=True)

    items = [serialize_notification(item) for item in qs[:100]]
    return JsonResponse({"notifications": items, "count": len(items), "unread_count": unread_count})


@require_http_methods(["PATCH"])
@api_login_required
def notification_detail_view(request, notification_id: int):
    notification = get_object_or_404(Notification, pk=notification_id, recipient=request.user)
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response
    raw = data.get("is_read")
    if not isinstance(raw, bool):
        return JsonResponse({"error": "is_read must be true or false."}, status=400)

    notification.read_at = timezone.now() if raw else None
    notification.save(update_fields=["read_at"])
    return JsonResponse({"notification": serialize_notification(notification)})


@require_POST
@api_login_required
def notifications_mark_all_read_view(request):
    updated = Notification.objects.filter(recipient=request.user, read_at__isnull=True).update(
        read_at=timezone.now()
    )
    return JsonResponse({"message": "All notifications marked as read.", "updated": updated, "unread_count": 0})
