from django.contrib import admin

from apps.academic_calendar.models import CalendarEvent


@admin.register(CalendarEvent)
class CalendarEventAdmin(admin.ModelAdmin):
    list_display = ("title", "event_type", "course", "starts_at", "ends_at", "created_by")
    list_filter = ("event_type", "course", "starts_at")
    search_fields = ("title", "description", "course__code")
