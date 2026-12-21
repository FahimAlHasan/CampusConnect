"""Custom User model for CampusConnect."""

import uuid
from pathlib import Path

from django.contrib.auth.models import AbstractUser, UserManager as DjangoUserManager
from django.db import models


def avatar_upload_path(instance, filename: str) -> str:
    """Store avatars under a UUID filename to avoid collisions and path traversal."""
    ext = Path(filename).suffix.lower() or ".png"
    return f"avatars/{uuid.uuid4().hex}{ext}"


class UserManager(DjangoUserManager):
    """Custom manager that keeps superusers mapped to the admin role."""

    def create_user(self, username, email=None, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        email = self.normalize_email(email).lower()
        return super().create_user(username, email=email, password=password, **extra_fields)

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)
        extra_fields.setdefault("approval_status", User.ApprovalStatus.APPROVED)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self.create_user(username, email=email, password=password, **extra_fields)


class User(AbstractUser):
    """CampusConnect user supporting student, instructor, and admin roles."""

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        INSTRUCTOR = "instructor", "Instructor"
        ADMIN = "admin", "Administrator"

    class ApprovalStatus(models.TextChoices):
        APPROVED = "approved", "Approved"
        PENDING = "pending", "Pending Approval"
        REJECTED = "rejected", "Rejected"

    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STUDENT,
    )
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.APPROVED,
    )
    phone = models.CharField(max_length=30, blank=True)
    student_id = models.CharField(max_length=50, unique=True, null=True, blank=True)
    department = models.CharField(max_length=120, blank=True)
    semester = models.CharField(max_length=50, blank=True)
    designation = models.CharField(max_length=120, blank=True)
    profile_picture = models.ImageField(
        upload_to=avatar_upload_path,
        null=True,
        blank=True,
    )

    objects = UserManager()

    REQUIRED_FIELDS = ["email"]

    class Meta:
        ordering = ["date_joined"]

    def __str__(self):
        full_name = self.get_full_name().strip()
        label = full_name or self.username
        return f"{label} ({self.get_role_display()})"

    def clean(self):
        super().clean()
        if self.email:
            self.email = self.email.strip().lower()
        if self.student_id == "":
            self.student_id = None
