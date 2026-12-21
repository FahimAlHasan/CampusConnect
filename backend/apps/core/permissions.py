"""Shared authentication and role-based permission decorators for JSON views."""

from functools import wraps

from django.http import JsonResponse


def api_login_required(view_func):
    """Require an authenticated, active user; return JSON 401/403 instead of redirecting."""

    @wraps(view_func)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"error": "Authentication required."}, status=401)
        if not request.user.is_active:
            return JsonResponse({"error": "This account is inactive."}, status=403)
        return view_func(request, *args, **kwargs)

    return wrapped


def role_required(*allowed_roles):
    """Require an authenticated user whose role is in allowed_roles."""

    def decorator(view_func):
        @wraps(view_func)
        @api_login_required
        def wrapped(request, *args, **kwargs):
            if request.user.role not in allowed_roles:
                return JsonResponse(
                    {"error": "You do not have permission to perform this action."},
                    status=403,
                )
            return view_func(request, *args, **kwargs)

        return wrapped

    return decorator
