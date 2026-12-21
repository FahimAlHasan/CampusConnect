"""Core views: health check JSON endpoint and React SPA shell."""

from django.db import connection
from django.db.utils import OperationalError
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET

from apps.core.vite import get_vite_assets


@require_GET
def health_check(request):
    """Return application and database connectivity status."""
    db_connected = False
    db_error = None

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db_connected = True
    except OperationalError as exc:
        db_error = str(exc).splitlines()[0] if str(exc) else "Database connection failed"

    status_code = 200 if db_connected else 503
    payload = {
        "status": "ok" if db_connected else "degraded",
        "app": "CampusConnect",
        "database": "connected" if db_connected else "disconnected",
    }
    if db_error:
        payload["detail"] = "Configure PostgreSQL credentials in .env and verify the database exists."

    return JsonResponse(payload, status=status_code)


@require_GET
def spa_index(request):
    """Serve the React single-page application template."""
    context = get_vite_assets()
    return render(request, "index.html", context)
