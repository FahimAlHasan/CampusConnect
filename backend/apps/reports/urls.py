from django.urls import path

from apps.reports import views

urlpatterns = [
    path("export/", views.export_report, name="report-export"),
]
