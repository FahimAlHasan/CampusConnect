from django.urls import path

from apps.notifications import views

urlpatterns = [
    path("", views.notifications_list_view, name="notifications-list"),
    path("read-all/", views.notifications_mark_all_read_view, name="notifications-read-all"),
    path("<int:notification_id>/", views.notification_detail_view, name="notification-detail"),
]
