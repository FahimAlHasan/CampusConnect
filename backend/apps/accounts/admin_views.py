"""Administrator user management and instructor approval JSON views."""

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_http_methods, require_POST

from apps.accounts.models import User
from apps.accounts.serializers import serialize_user
from apps.core.http import parse_json_body
from apps.core.permissions import role_required

VALID_ROLES = {User.Role.STUDENT, User.Role.INSTRUCTOR, User.Role.ADMIN}
VALID_APPROVAL_STATUSES = {
    User.ApprovalStatus.APPROVED,
    User.ApprovalStatus.PENDING,
    User.ApprovalStatus.REJECTED,
}


def _user_summary_counts() -> dict:
    """Return platform-wide user counts for admin dashboards and filters."""
    return {
        "total": User.objects.count(),
        "students": User.objects.filter(role=User.Role.STUDENT).count(),
        "instructors": User.objects.filter(role=User.Role.INSTRUCTOR).count(),
        "admins": User.objects.filter(role=User.Role.ADMIN).count(),
        "pending_instructors": User.objects.filter(
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.PENDING,
        ).count(),
        "inactive": User.objects.filter(is_active=False).count(),
    }


def _parse_bool(value):
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "on"}:
        return True
    if text in {"0", "false", "no", "off"}:
        return False
    return None


@require_http_methods(["GET", "POST"])
@role_required(User.Role.ADMIN)
def admin_users_view(request):
    """List/filter all users (GET) or create a new user account (POST)."""
    if request.method == "GET":
        qs = User.objects.all().order_by("-date_joined")

        q = request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(username__icontains=q)
                | Q(email__icontains=q)
                | Q(first_name__icontains=q)
                | Q(last_name__icontains=q)
                | Q(student_id__icontains=q)
                | Q(department__icontains=q)
            )

        role = request.GET.get("role", "").strip().lower()
        if role in VALID_ROLES:
            qs = qs.filter(role=role)

        approval_status = request.GET.get("approval_status", "").strip().lower()
        if approval_status in VALID_APPROVAL_STATUSES:
            qs = qs.filter(approval_status=approval_status)

        is_active_param = request.GET.get("is_active", "").strip()
        if is_active_param != "":
            parsed = _parse_bool(is_active_param)
            if parsed is not None:
                qs = qs.filter(is_active=parsed)

        return JsonResponse(
            {
                "users": [serialize_user(u) for u in qs],
                "summary": _user_summary_counts(),
            }
        )

    # POST — create a new user (admin-created accounts are approved by default)
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    first_name = str(data.get("first_name", "")).strip()
    last_name = str(data.get("last_name", "")).strip()
    role = str(data.get("role", User.Role.STUDENT)).strip().lower()
    phone = str(data.get("phone", "")).strip()[:30]
    student_id = str(data.get("student_id", "")).strip() or None
    department = str(data.get("department", "")).strip()[:120]
    semester = str(data.get("semester", "")).strip()[:50]
    designation = str(data.get("designation", "")).strip()[:120]
    is_active = True if "is_active" not in data else bool(_parse_bool(data.get("is_active")))

    errors = {}

    if not username:
        errors["username"] = "Username is required."
    elif len(username) < 3:
        errors["username"] = "Username must be at least 3 characters."
    elif User.objects.filter(username__iexact=username).exists():
        errors["username"] = "This username is already taken."

    if not email:
        errors["email"] = "Email address is required."
    else:
        try:
            validate_email(email)
        except ValidationError:
            errors["email"] = "Enter a valid email address."
        else:
            if User.objects.filter(email__iexact=email).exists():
                errors["email"] = "An account with this email already exists."

    if not first_name:
        errors["first_name"] = "First name is required."
    if not last_name:
        errors["last_name"] = "Last name is required."

    if role not in VALID_ROLES:
        errors["role"] = "Role must be student, instructor, or admin."

    if role == User.Role.STUDENT and student_id:
        if User.objects.filter(student_id__iexact=student_id).exists():
            errors["student_id"] = "This student ID is already registered."

    if not password:
        errors["password"] = "Password is required."
    else:
        temp_user = User(
            username=username,
            email=email,
            first_name=first_name,
            last_name=last_name,
        )
        try:
            validate_password(password, user=temp_user)
        except ValidationError as exc:
            errors["password"] = " ".join(exc.messages)

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    user = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        role=role,
        approval_status=User.ApprovalStatus.APPROVED,
        is_active=is_active,
        is_staff=(role == User.Role.ADMIN),
        phone=phone,
        student_id=student_id if role == User.Role.STUDENT else None,
        department=department,
        semester=semester if role == User.Role.STUDENT else "",
        designation=designation if role == User.Role.INSTRUCTOR else "",
    )

    return JsonResponse(
        {
            "message": "User account created successfully.",
            "user": serialize_user(user),
        },
        status=201,
    )


@require_http_methods(["GET", "PUT", "PATCH"])
@role_required(User.Role.ADMIN)
def admin_user_detail_view(request, user_id: int):
    """Retrieve or update a specific user account."""
    target = get_object_or_404(User, pk=user_id)

    if request.method == "GET":
        return JsonResponse({"user": serialize_user(target)})

    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    errors = {}
    is_self = target.pk == request.user.pk

    if "first_name" in data:
        val = str(data.get("first_name", "")).strip()
        if not val:
            errors["first_name"] = "First name is required."
        else:
            target.first_name = val

    if "last_name" in data:
        val = str(data.get("last_name", "")).strip()
        if not val:
            errors["last_name"] = "Last name is required."
        else:
            target.last_name = val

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
                if User.objects.filter(email__iexact=email).exclude(pk=target.pk).exists():
                    errors["email"] = "An account with this email already exists."
                else:
                    target.email = email

    if "role" in data:
        new_role = str(data.get("role", "")).strip().lower()
        if new_role not in VALID_ROLES:
            errors["role"] = "Role must be student, instructor, or admin."
        elif is_self and new_role != User.Role.ADMIN:
            errors["role"] = "You cannot remove your own administrator role."
        else:
            target.role = new_role
            target.is_staff = target.is_superuser or (new_role == User.Role.ADMIN)

    if "is_active" in data:
        parsed_active = _parse_bool(data.get("is_active"))
        if parsed_active is None:
            errors["is_active"] = "Invalid active status value."
        elif is_self and not parsed_active:
            errors["is_active"] = "You cannot deactivate your own account."
        else:
            target.is_active = parsed_active

    if "phone" in data:
        target.phone = str(data.get("phone", "")).strip()[:30]

    if "department" in data:
        target.department = str(data.get("department", "")).strip()[:120]

    if target.role == User.Role.STUDENT:
        if "student_id" in data:
            student_id = str(data.get("student_id", "")).strip() or None
            if (
                student_id
                and User.objects.filter(student_id__iexact=student_id).exclude(pk=target.pk).exists()
            ):
                errors["student_id"] = "This student ID is already registered."
            else:
                target.student_id = student_id
        if "semester" in data:
            target.semester = str(data.get("semester", "")).strip()[:50]
    else:
        target.student_id = None
        target.semester = ""

    if target.role == User.Role.INSTRUCTOR:
        if "designation" in data:
            target.designation = str(data.get("designation", "")).strip()[:120]
    elif "role" in data and target.role != User.Role.INSTRUCTOR:
        target.designation = ""

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    target.save()
    return JsonResponse(
        {
            "message": "User updated successfully.",
            "user": serialize_user(target),
        }
    )


@require_POST
@role_required(User.Role.ADMIN)
def admin_approve_instructor_view(request, user_id: int):
    """Approve a pending or rejected instructor account and activate it."""
    target = get_object_or_404(User, pk=user_id)
    if target.role != User.Role.INSTRUCTOR:
        return JsonResponse({"error": "Only instructor accounts require approval."}, status=400)

    target.approval_status = User.ApprovalStatus.APPROVED
    target.is_active = True
    target.save(update_fields=["approval_status", "is_active"])
    return JsonResponse(
        {
            "message": f"{target.get_full_name() or target.username} has been approved.",
            "user": serialize_user(target),
        }
    )


@require_POST
@role_required(User.Role.ADMIN)
def admin_reject_instructor_view(request, user_id: int):
    """Reject a pending instructor account and keep it inactive."""
    target = get_object_or_404(User, pk=user_id)
    if target.role != User.Role.INSTRUCTOR:
        return JsonResponse({"error": "Only instructor accounts can be rejected here."}, status=400)

    target.approval_status = User.ApprovalStatus.REJECTED
    target.is_active = False
    target.save(update_fields=["approval_status", "is_active"])
    return JsonResponse(
        {
            "message": f"{target.get_full_name() or target.username} has been rejected.",
            "user": serialize_user(target),
        }
    )


@require_POST
@role_required(User.Role.ADMIN)
def admin_reset_password_view(request, user_id: int):
    """Reset a user's password as an administrator."""
    target = get_object_or_404(User, pk=user_id)
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    new_password = str(data.get("new_password", ""))
    new_password_confirm = str(data.get("new_password_confirm", new_password))

    errors = {}
    if not new_password:
        errors["new_password"] = "New password is required."
    elif new_password != new_password_confirm:
        errors["new_password_confirm"] = "Passwords do not match."
    else:
        try:
            validate_password(new_password, user=target)
        except ValidationError as exc:
            errors["new_password"] = " ".join(exc.messages)

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    target.set_password(new_password)
    target.save(update_fields=["password"])
    return JsonResponse(
        {"message": f"Password reset successfully for {target.username}."}
    )
