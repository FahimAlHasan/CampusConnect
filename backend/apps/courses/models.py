"""Database models for CampusConnect courses."""

import secrets
import string

from django.conf import settings
from django.db import models

ENROLLMENT_CODE_ALPHABET = string.ascii_uppercase + string.digits


def generate_enrollment_code(length: int = 8) -> str:
    """Generate a random uppercase alphanumeric enrollment code."""
    return "".join(secrets.choice(ENROLLMENT_CODE_ALPHABET) for _ in range(length))


class Course(models.Model):
    """Academic course taught by an instructor and overseen by administrators."""

    title = models.CharField(max_length=200)
    code = models.CharField(max_length=32, unique=True)
    description = models.TextField(blank=True)
    instructor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="taught_courses",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_courses",
    )
    semester = models.CharField(max_length=50)
    academic_year = models.CharField(max_length=20)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    enrollment_code = models.CharField(max_length=16, unique=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.code} — {self.title}"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        if not self.enrollment_code:
            code = generate_enrollment_code()
            while Course.objects.filter(enrollment_code=code).exists():
                code = generate_enrollment_code()
            self.enrollment_code = code
        super().save(*args, **kwargs)
