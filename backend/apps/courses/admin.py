"""Django admin configuration for courses."""

from django.contrib import admin

from apps.courses.models import Course, CourseMaterial, Enrollment


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("code", "title", "instructor", "semester", "academic_year", "is_active")
    list_filter = ("is_active", "semester", "academic_year")
    search_fields = ("code", "title", "description", "enrollment_code")


@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ("course", "student", "method", "enrolled_at")
    list_filter = ("method", "course")
    search_fields = ("course__code", "student__username", "student__email", "student__student_id")


@admin.register(CourseMaterial)
class CourseMaterialAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "original_filename", "file_size", "uploaded_by", "created_at")
    list_filter = ("course",)
    search_fields = ("title", "description", "original_filename", "course__code")
