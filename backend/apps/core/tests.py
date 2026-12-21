"""Tests for core SPA serving and health check endpoints."""

from unittest.mock import MagicMock, patch

from django.db.utils import OperationalError
from django.test import SimpleTestCase
from django.urls import reverse


class CoreEndpointTests(SimpleTestCase):
    def test_health_check_returns_ok_when_db_connected(self):
        mock_conn = MagicMock()
        mock_conn.cursor.return_value.__enter__.return_value.fetchone.return_value = (1,)
        with patch("apps.core.views.connection", mock_conn):
            response = self.client.get(reverse("api-health"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "status": "ok",
                "app": "CampusConnect",
                "database": "connected",
            },
        )

    def test_health_check_returns_503_when_db_unavailable(self):
        mock_conn = MagicMock()
        mock_conn.cursor.side_effect = OperationalError("down")
        with patch("apps.core.views.connection", mock_conn):
            response = self.client.get(reverse("api-health"))

        self.assertEqual(response.status_code, 503)
        data = response.json()
        self.assertEqual(data["status"], "degraded")
        self.assertEqual(data["database"], "disconnected")
        self.assertIn("detail", data)

    def test_spa_index_serves_root_and_nested_routes(self):
        for route in ("/", "/dashboard", "/courses/101"):
            with self.subTest(route=route):
                response = self.client.get(route)
                self.assertEqual(response.status_code, 200)
                self.assertContains(response, "CampusConnect")

    def test_unknown_api_route_does_not_fall_back_to_spa(self):
        response = self.client.get("/api/does-not-exist/")
        self.assertEqual(response.status_code, 404)
