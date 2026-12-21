"""URL routes for course management endpoints."""

from django.urls import path

from apps.courses import views

urlpatterns = [
    path("", views.courses_view, name="courses-list"),
    path("instructors/", views.instructors_list_view, name="courses-instructors"),
    path("<int:course_id>/", views.course_detail_view, name="course-detail"),
]
