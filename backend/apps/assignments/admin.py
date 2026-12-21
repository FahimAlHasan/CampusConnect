"""Django admin configuration for assignments."""

from django.contrib import admin

from apps.assignments.models import Assignment


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "deadline", "max_marks", "allow_late_submission")
    list_filter = ("allow_late_submission", "course")
    search_fields = ("title", "description", "course__code")
