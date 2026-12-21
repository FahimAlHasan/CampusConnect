"""API URL routes for core endpoints."""

from django.urls import path

from apps.core import views

urlpatterns = [
    path("health/", views.health_check, name="api-health"),
]
