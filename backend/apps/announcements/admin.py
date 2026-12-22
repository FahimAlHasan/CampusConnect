from django.contrib import admin

from apps.announcements.models import Announcement


@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "published_by", "published_at")
    list_filter = ("course", "published_at")
    search_fields = ("title", "content", "course__code")
