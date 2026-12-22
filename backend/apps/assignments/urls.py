"""URL routes for assignment management endpoints."""

from django.urls import path

from apps.assignments import views

urlpatterns = [
    path("", views.assignments_view, name="assignments-list"),
    path("<int:assignment_id>/", views.assignment_detail_view, name="assignment-detail"),
    path("<int:assignment_id>/reference-file/", views.reference_file_view, name="assignment-reference-file"),
    path("<int:assignment_id>/reference-file/download/", views.download_reference_file_view, name="assignment-reference-download"),
    path("<int:assignment_id>/submissions/", views.submissions_view, name="assignment-submissions"),
    path("<int:assignment_id>/submissions/<int:submission_id>/download/", views.download_submission_view, name="assignment-submission-download"),
    path("<int:assignment_id>/submissions/<int:submission_id>/grade/", views.grade_submission_view, name="assignment-submission-grade"),
    path("<int:assignment_id>/submissions/<int:submission_id>/feedback-download/", views.download_feedback_file_view, name="assignment-feedback-download"),
]
