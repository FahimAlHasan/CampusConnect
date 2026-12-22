"""Course and platform-wide announcement model."""

from django.conf import settings
from django.db import models

from apps.courses.models import Course


class Announcement(models.Model):
    """An announcement for one course or the whole CampusConnect platform."""

    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name="announcements",
        null=True,
        blank=True,
    )
    title = models.CharField(max_length=200)
    content = models.TextField()
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="published_announcements",
        null=True,
        blank=True,
    )
    published_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-published_at", "-id"]

    @property
    def is_platform_wide(self):
        return self.course_id is None

    def __str__(self):
        scope = "Platform" if self.is_platform_wide else self.course.code
        return f"{scope}: {self.title}"
