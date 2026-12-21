"""Profile management, avatar upload/serving, and password change views."""

import mimetypes
from pathlib import Path

from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_GET, require_http_methods, require_POST
from PIL import Image, UnidentifiedImageError

from apps.accounts.models import User
from apps.accounts.serializers import serialize_user
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required

ALLOWED_AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB


@require_http_methods(["GET", "PUT", "PATCH"])
@api_login_required
def profile_view(request):
    """Retrieve or update the logged-in user's own profile information."""
    user = request.user

    if request.method == "GET":
        return JsonResponse({"user": serialize_user(user)})

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    errors = {}

    if "first_name" in data:
        first_name = str(data.get("first_name", "")).strip()
        if not first_name:
            errors["first_name"] = "First name is required."
        else:
            user.first_name = first_name

    if "last_name" in data:
        last_name = str(data.get("last_name", "")).strip()
        if not last_name:
            errors["last_name"] = "Last name is required."
        else:
            user.last_name = last_name

    if "email" in data:
        email = str(data.get("email", "")).strip().lower()
        if not email:
            errors["email"] = "Email address is required."
        else:
            try:
                validate_email(email)
            except ValidationError:
                errors["email"] = "Enter a valid email address."
            else:
                if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
                    errors["email"] = "This email address is already in use."
                else:
                    user.email = email

    if "phone" in data:
        user.phone = str(data.get("phone", "")).strip()[:30]

    if "department" in data:
        user.department = str(data.get("department", "")).strip()[:120]

    if user.role == User.Role.STUDENT:
        if "student_id" in data:
            student_id = str(data.get("student_id", "")).strip() or None
            if student_id and User.objects.filter(student_id__iexact=student_id).exclude(pk=user.pk).exists():
                errors["student_id"] = "This student ID is already registered."
            else:
                user.student_id = student_id
        if "semester" in data:
            user.semester = str(data.get("semester", "")).strip()[:50]

    if user.role == User.Role.INSTRUCTOR and "designation" in data:
        user.designation = str(data.get("designation", "")).strip()[:120]

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    user.save()
    return JsonResponse(
        {
            "message": "Profile updated successfully.",
            "user": serialize_user(user),
        }
    )


def _delete_old_avatar(user: User, old_name: str | None) -> None:
    if old_name:
        user.profile_picture.storage.delete(old_name)


@require_http_methods(["POST", "DELETE"])
@api_login_required
def avatar_view(request):
    """Upload, replace, or remove the logged-in user's profile picture."""
    user = request.user

    if request.method == "DELETE":
        if not user.profile_picture:
            return JsonResponse({"message": "No profile picture to remove.", "user": serialize_user(user)})
        old_name = user.profile_picture.name
        user.profile_picture = None
        user.save(update_fields=["profile_picture"])
        _delete_old_avatar(user, old_name)
        return JsonResponse({"message": "Profile picture removed.", "user": serialize_user(user)})

    uploaded = request.FILES.get("profile_picture")
    if not uploaded:
        return JsonResponse({"error": "Please select an image file to upload."}, status=400)

    ext = Path(uploaded.name).suffix.lower()
    if ext not in ALLOWED_AVATAR_EXTENSIONS:
        return JsonResponse(
            {"error": "Unsupported image format. Allowed formats: JPG, JPEG, PNG, WEBP."},
            status=400,
        )

    if uploaded.size > MAX_AVATAR_SIZE_BYTES:
        return JsonResponse(
            {"error": "Image file is too large. Maximum size is 2 MB."},
            status=400,
        )

    # Verify the uploaded bytes are a genuine image (not a renamed executable/text file).
    try:
        with Image.open(uploaded) as img:
            img.verify()
        uploaded.seek(0)
    except (UnidentifiedImageError, OSError, SyntaxError):
        return JsonResponse(
            {"error": "The uploaded file is not a valid image."},
            status=400,
        )

    old_name = user.profile_picture.name if user.profile_picture else None
    user.profile_picture = uploaded
    user.save(update_fields=["profile_picture"])
    if old_name and old_name != user.profile_picture.name:
        _delete_old_avatar(user, old_name)

    return JsonResponse(
        {
            "message": "Profile picture updated.",
            "user": serialize_user(user),
        }
    )


@require_GET
@api_login_required
def avatar_serve_view(request, user_id: int):
    """Serve a user's profile picture to authenticated users safely."""
    target = get_object_or_404(User, pk=user_id)
    if not target.profile_picture:
        raise Http404("Profile picture not found.")

    try:
        file_handle = target.profile_picture.open("rb")
    except FileNotFoundError as exc:
        raise Http404("Profile picture file missing.") from exc

    content_type, _ = mimetypes.guess_type(target.profile_picture.name)
    response = FileResponse(file_handle, content_type=content_type or "application/octet-stream")
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_POST
@api_login_required
def change_password_view(request):
    """Change the logged-in user's password while keeping their session active."""
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    current_password = str(data.get("current_password", ""))
    new_password = str(data.get("new_password", ""))
    new_password_confirm = str(data.get("new_password_confirm", ""))

    errors = {}
    user = request.user

    if not current_password:
        errors["current_password"] = "Current password is required."
    elif not user.check_password(current_password):
        errors["current_password"] = "Current password is incorrect."

    if not new_password:
        errors["new_password"] = "New password is required."
    elif new_password != new_password_confirm:
        errors["new_password_confirm"] = "New passwords do not match."
    elif current_password and current_password == new_password:
        errors["new_password"] = "New password must be different from your current password."
    else:
        try:
            validate_password(new_password, user=user)
        except ValidationError as exc:
            errors["new_password"] = " ".join(exc.messages)

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    user.set_password(new_password)
    user.save(update_fields=["password"])
    # Preserve the user's current login session after changing the password hash.
    update_session_auth_hash(request, user)

    return JsonResponse({"message": "Password changed successfully."})
