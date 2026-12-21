"""Database models for CampusConnect courses."""

import secrets
import string
import uuid
from pathlib import Path

from django.conf import settings
from django.db import models

ENROLLMENT_CODE_ALPHABET = string.ascii_uppercase + string.digits


def generate_enrollment_code(length: int = 8) -> str:
    """Generate a random uppercase alphanumeric enrollment code."""
    return "".join(secrets.choice(ENROLLMENT_CODE_ALPHABET) for _ in range(length))


def material_upload_path(instance, filename: str) -> str:
    """Store course material files under a UUID filename to avoid collisions/path traversal."""
    ext = Path(filename).suffix.lower()
    return f"course_materials/{instance.course_id}/{uuid.uuid4().hex}{ext}"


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


class Enrollment(models.Model):
    """Links a student user to a course they are enrolled in."""

    class Method(models.TextChoices):
        CODE = "code", "Enrollment Code"
        INSTRUCTOR = "instructor", "Added by Instructor"
        ADMIN = "admin", "Added by Administrator"

    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name="enrollments",
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="enrollments",
    )
    method = models.CharField(
        max_length=20,
        choices=Method.choices,
        default=Method.CODE,
    )
    enrolled_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-enrolled_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["course", "student"],
                name="unique_course_student_enrollment",
            )
        ]

    def __str__(self):
        return f"{self.student.username} -> {self.course.code}"


class CourseMaterial(models.Model):
    """Downloadable lecture notes, slides, or reference files attached to a course."""

    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name="materials",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    file = models.FileField(upload_to=material_upload_path)
    original_filename = models.CharField(max_length=255)
    file_size = models.PositiveBigIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_materials",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.course.code}: {self.title}"
