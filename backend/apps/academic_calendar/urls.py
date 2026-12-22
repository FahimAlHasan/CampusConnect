from django.urls import path

from apps.academic_calendar import views

urlpatterns = [
    path("", views.calendar_events_view, name="calendar-events"),
    path("<int:event_id>/", views.calendar_event_detail_view, name="calendar-event-detail"),
]
