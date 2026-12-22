"""Root URL configuration for CampusConnect."""

from django.contrib import admin
from django.urls import include, path, re_path

from apps.core.views import spa_index

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/profile/", include("apps.accounts.profile_urls")),
    path("api/admin/users/", include("apps.accounts.admin_urls")),
    path("api/courses/", include("apps.courses.urls")),
    path("api/assignments/", include("apps.assignments.urls")),
    path("api/announcements/", include("apps.announcements.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/calendar/", include("apps.academic_calendar.urls")),
    path("api/analytics/", include("apps.analytics.urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/search/", include("apps.global_search.urls")),
    path("api/", include("apps.core.urls")),
    # Catch-all route so React Router handles client-side paths.
    # Excludes api/, admin/, static/, and media/ prefixes.
    re_path(r"^(?!api/|admin/|static/|media/).*$", spa_index, name="spa-index"),
]
