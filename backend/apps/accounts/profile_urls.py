"""URL routes for profile management and password change endpoints."""

from django.urls import path

from apps.accounts import profile_views

urlpatterns = [
    path("", profile_views.profile_view, name="profile-detail"),
    path("avatar/", profile_views.avatar_view, name="profile-avatar"),
    path("avatar/<int:user_id>/", profile_views.avatar_serve_view, name="profile-avatar-serve"),
    path("change-password/", profile_views.change_password_view, name="profile-change-password"),
]
