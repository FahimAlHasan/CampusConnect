"""Serialization helpers for User records."""

from pathlib import Path


def serialize_user(user) -> dict:
    """Return a safe, JSON-serializable representation of a user (never includes password)."""
    profile_picture_url = (
        f"/api/profile/avatar/{user.id}/?v={Path(user.profile_picture.name).stem}"
        if user.profile_picture
        else ""
    )
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.get_full_name().strip() or user.username,
        "role": user.role,
        "role_label": user.get_role_display(),
        "approval_status": user.approval_status,
        "is_active": user.is_active,
        "phone": user.phone,
        "student_id": user.student_id or "",
        "department": user.department,
        "semester": user.semester,
        "designation": user.designation,
        "profile_picture_url": profile_picture_url,
        "date_joined": user.date_joined.isoformat() if user.date_joined else None,
    }
