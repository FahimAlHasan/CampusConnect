"""Django admin configuration for courses."""

from django.contrib import admin

from apps.courses.models import Course


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("code", "title", "instructor", "semester", "academic_year", "is_active")
    list_filter = ("is_active", "semester", "academic_year")
    search_fields = ("code", "title", "description", "enrollment_code")
