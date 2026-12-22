"""Django admin configuration for assignments."""

from django.contrib import admin

from apps.assignments.models import Assignment, Submission


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "deadline", "max_marks", "allow_late_submission")
    list_filter = ("allow_late_submission", "course")
    search_fields = ("title", "description", "course__code")


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ("assignment", "student", "original_filename", "marks", "is_late", "submitted_at", "graded_at")
    list_filter = ("is_late", "assignment__course")
    search_fields = ("assignment__title", "student__username", "student__email", "original_filename")
