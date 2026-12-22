from django.urls import path

from apps.announcements import views

urlpatterns = [
    path("", views.announcements_view, name="announcements-list"),
    path("<int:announcement_id>/", views.announcement_detail_view, name="announcement-detail"),
]
