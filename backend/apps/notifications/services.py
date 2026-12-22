"""Helpers for creating deduplicated in-app notifications."""

from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import User
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


def notify_users(user_ids, notification_type, title, message, url, dedupe_key):
    """Create one notification per user, safely ignoring duplicate event delivery."""
    for user_id in set(user_ids):
        Notification.objects.get_or_create(
            recipient_id=user_id,
            dedupe_key=f"{dedupe_key}:{user_id}",
            defaults={
                "notification_type": notification_type,
                "title": title,
                "message": message,
                "url": url,
            },
        )


def notify_course_students(course: Course, notification_type, title, message, url, dedupe_key):
    student_ids = Enrollment.objects.filter(course=course).values_list("student_id", flat=True)
    notify_users(student_ids, notification_type, title, message, url, dedupe_key)


def notify_platform_users(notification_type, title, message, url, dedupe_key):
    user_ids = User.objects.filter(is_active=True).values_list("id", flat=True)
    notify_users(user_ids, notification_type, title, message, url, dedupe_key)


def create_upcoming_deadline_notifications(user):
    """Create a single reminder for each enrolled assignment due in the next day."""
    if user.role != User.Role.STUDENT:
        return

    from apps.assignments.models import Assignment

    now = timezone.now()
    upcoming = Assignment.objects.filter(
        course__enrollments__student=user,
        deadline__gt=now,
        deadline__lte=now + timedelta(hours=24),
    ).exclude(submissions__student=user)

    for assignment in upcoming.select_related("course"):
        Notification.objects.get_or_create(
            recipient=user,
            dedupe_key=f"deadline_24h:{assignment.id}:{user.id}",
            defaults={
                "notification_type": Notification.Type.DEADLINE,
                "title": "Assignment deadline approaching",
                "message": f"{assignment.title} for {assignment.course.code} is due within 24 hours.",
                "url": f"/assignments/{assignment.id}",
            },
        )
