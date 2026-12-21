"""URL routes for administrator user management endpoints."""

from django.urls import path

from apps.accounts import admin_views

urlpatterns = [
    path("", admin_views.admin_users_view, name="admin-users-list"),
    path("<int:user_id>/", admin_views.admin_user_detail_view, name="admin-user-detail"),
    path("<int:user_id>/approve/", admin_views.admin_approve_instructor_view, name="admin-user-approve"),
    path("<int:user_id>/reject/", admin_views.admin_reject_instructor_view, name="admin-user-reject"),
    path("<int:user_id>/reset-password/", admin_views.admin_reset_password_view, name="admin-user-reset-password"),
]
