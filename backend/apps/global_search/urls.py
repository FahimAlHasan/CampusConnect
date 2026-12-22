from django.urls import path

from apps.global_search import views

urlpatterns = [
    path("", views.global_search_view, name="global-search"),
]
