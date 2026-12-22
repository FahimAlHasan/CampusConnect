"""Database models for CampusConnect assignments."""

import uuid
from pathlib import Path

from django.conf import settings
from django.db import models

from apps.courses.models import Course


def assignment_ref_upload_path(instance, filename: str) -> str:
    """Store assignment reference files under a UUID filename."""
    ext = Path(filename).suffix.lower()
    return f"assignments/reference/{instance.course_id}/{uuid.uuid4().hex}{ext}"


def submission_upload_path(instance, filename: str) -> str:
    """Store each student's submission under an unguessable file name."""
    ext = Path(filename).suffix.lower()
    return f"assignments/submissions/{instance.assignment_id}/{instance.student_id}/{uuid.uuid4().hex}{ext}"


def submission_feedback_upload_path(instance, filename: str) -> str:
    ext = Path(filename).suffix.lower()
    return f"assignments/feedback/{instance.assignment_id}/{instance.student_id}/{uuid.uuid4().hex}{ext}"


class Assignment(models.Model):
    """Course assignment with deadline, marks, submission rules, and optional reference file."""

    course = models.ForeignKey(
        Course,
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    instructions = models.TextField(blank=True)
    deadline = models.DateTimeField()
    max_marks = models.DecimalField(max_digits=6, decimal_places=2, default=100)
    reference_file = models.FileField(
        upload_to=assignment_ref_upload_path,
        null=True,
        blank=True,
    )
    reference_filename = models.CharField(max_length=255, blank=True)
    reference_file_size = models.PositiveBigIntegerField(default=0)
    allowed_extensions = models.CharField(
        max_length=200,
        default="pdf,doc,docx,txt,zip",
        help_text="Comma-separated allowed submission file extensions without dots.",
    )
    max_file_size_mb = models.PositiveIntegerField(default=10)
    allow_late_submission = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_assignments",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["deadline", "-created_at"]

    def __str__(self):
        return f"{self.course.code}: {self.title}"

    def allowed_extension_list(self) -> list[str]:
        return [
            ext.strip().lower().lstrip(".")
            for ext in self.allowed_extensions.split(",")
            if ext.strip()
        ]


class Submission(models.Model):
    """A student's latest file submission for one assignment."""

    assignment = models.ForeignKey(
        Assignment,
        on_delete=models.CASCADE,
        related_name="submissions",
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="assignment_submissions",
    )
    file = models.FileField(upload_to=submission_upload_path)
    original_filename = models.CharField(max_length=255)
    file_size = models.PositiveBigIntegerField(default=0)
    is_late = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(auto_now=True)
    marks = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    feedback = models.TextField(blank=True)
    feedback_file = models.FileField(
        upload_to=submission_feedback_upload_path,
        null=True,
        blank=True,
    )
    feedback_filename = models.CharField(max_length=255, blank=True)
    feedback_file_size = models.PositiveBigIntegerField(default=0)
    graded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="graded_submissions",
    )
    graded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-submitted_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["assignment", "student"],
                name="unique_assignment_student_submission",
            )
        ]

    def __str__(self):
        return f"{self.student} -> {self.assignment}"
