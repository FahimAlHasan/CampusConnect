"""Private in-app notifications for CampusConnect users."""

from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Type(models.TextChoices):
        ASSIGNMENT = "assignment", "New Assignment"
        ANNOUNCEMENT = "announcement", "Announcement"
        GRADE = "grade", "Grade or Feedback"
        DEADLINE = "deadline", "Upcoming Deadline"
        EVENT = "event", "Calendar Event"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(max_length=20, choices=Type.choices)
    title = models.CharField(max_length=200)
    message = models.TextField()
    url = models.CharField(max_length=300)
    dedupe_key = models.CharField(max_length=220, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["recipient", "dedupe_key"],
                name="unique_recipient_notification_dedupe_key",
            )
        ]

    @property
    def is_read(self):
        return self.read_at is not None

    def __str__(self):
        return f"{self.recipient}: {self.title}"
