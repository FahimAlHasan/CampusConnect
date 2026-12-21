"""Session-based authentication JSON views for CampusConnect."""

from django.contrib.auth import login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from apps.accounts.models import User
from apps.accounts.serializers import serialize_user
from apps.core.http import parse_json_body
from apps.core.permissions import api_login_required

SELF_REGISTRATION_ROLES = {User.Role.STUDENT, User.Role.INSTRUCTOR}


@require_GET
@ensure_csrf_cookie
def csrf_view(request):
    """Ensure the browser receives a CSRF cookie for subsequent POST/PUT/PATCH/DELETE calls."""
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
def register_view(request):
    """Register a new student (active immediately) or instructor (pending admin approval)."""
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    password_confirm = str(data.get("password_confirm", password))
    first_name = str(data.get("first_name", "")).strip()
    last_name = str(data.get("last_name", "")).strip()
    role = str(data.get("role", User.Role.STUDENT)).strip().lower()
    phone = str(data.get("phone", "")).strip()
    student_id = str(data.get("student_id", "")).strip() or None
    department = str(data.get("department", "")).strip()
    semester = str(data.get("semester", "")).strip()
    designation = str(data.get("designation", "")).strip()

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

    if role not in SELF_REGISTRATION_ROLES:
        errors["role"] = "Self-registration is only available for students and instructors."

    if student_id and role == User.Role.STUDENT:
        if User.objects.filter(student_id__iexact=student_id).exists():
            errors["student_id"] = "This student ID is already registered."

    if not password:
        errors["password"] = "Password is required."
    elif password != password_confirm:
        errors["password_confirm"] = "Passwords do not match."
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
        return JsonResponse({"error": "Please fix the validation errors.", "errors": errors}, status=400)

    is_instructor = role == User.Role.INSTRUCTOR
    user = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        role=role,
        approval_status=User.ApprovalStatus.PENDING if is_instructor else User.ApprovalStatus.APPROVED,
        is_active=not is_instructor,
        phone=phone,
        student_id=student_id if role == User.Role.STUDENT else None,
        department=department,
        semester=semester if role == User.Role.STUDENT else "",
        designation=designation if is_instructor else "",
    )

    if is_instructor:
        return JsonResponse(
            {
                "message": (
                    "Registration submitted. Your instructor account is pending administrator "
                    "approval before you can log in."
                ),
                "pending_approval": True,
                "user": serialize_user(user),
            },
            status=201,
        )

    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return JsonResponse(
        {
            "message": "Account created successfully.",
            "pending_approval": False,
            "user": serialize_user(user),
        },
        status=201,
    )


@require_POST
def login_view(request):
    """Log in using email (or username) and password via Django sessions."""
    data, error_response = parse_json_body(request)
    if error_response:
        return error_response

    identifier = str(data.get("identifier") or data.get("email") or data.get("username") or "").strip()
    password = str(data.get("password", ""))

    if not identifier or not password:
        return JsonResponse({"error": "Email/username and password are required."}, status=400)

    user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()

    # Check password before disclosing pending/deactivated status to avoid account enumeration.
    if user is None or not user.check_password(password):
        return JsonResponse({"error": "Invalid email/username or password."}, status=401)

    if user.approval_status == User.ApprovalStatus.PENDING:
        return JsonResponse(
            {"error": "Your instructor account is pending administrator approval."},
            status=403,
        )

    if user.approval_status == User.ApprovalStatus.REJECTED:
        return JsonResponse(
            {"error": "Your instructor registration request was rejected. Contact an administrator."},
            status=403,
        )

    if not user.is_active:
        return JsonResponse(
            {"error": "Your account has been deactivated. Contact an administrator."},
            status=403,
        )

    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return JsonResponse(
        {
            "message": "Logged in successfully.",
            "user": serialize_user(user),
        }
    )


@require_POST
def logout_view(request):
    """Log out the current user and flush the session."""
    logout(request)
    return JsonResponse({"message": "Logged out successfully."})


@require_GET
@api_login_required
def me_view(request):
    """Return the currently authenticated user's profile summary."""
    return JsonResponse({"user": serialize_user(request.user)})
