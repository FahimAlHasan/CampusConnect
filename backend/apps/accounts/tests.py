"""Automated tests for custom User model and session authentication endpoints."""

import json

from django.test import TestCase
from django.urls import reverse

from apps.accounts.models import User


class AuthTests(TestCase):
    def _post_json(self, url, payload):
        return self.client.post(
            url,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_csrf_endpoint_sets_cookie(self):
        response = self.client.get(reverse("auth-csrf"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("csrfToken", response.json())
        self.assertIn("csrftoken", response.cookies)

    def test_student_registration_creates_active_user_and_logs_in(self):
        response = self._post_json(
            reverse("auth-register"),
            {
                "username": "alice_s",
                "email": "Alice@University.edu",
                "first_name": "Alice",
                "last_name": "Rahman",
                "role": "student",
                "student_id": "STU-1001",
                "department": "CSE",
                "semester": "5th",
                "password": "StrongPassword!123",
                "password_confirm": "StrongPassword!123",
            },
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertFalse(data["pending_approval"])
        self.assertEqual(data["user"]["email"], "alice@university.edu")
        self.assertEqual(data["user"]["role"], User.Role.STUDENT)
        self.assertTrue(data["user"]["is_active"])
        self.assertNotIn("password", data["user"])

        me_response = self.client.get(reverse("auth-me"))
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["user"]["username"], "alice_s")

    def test_instructor_registration_requires_admin_approval(self):
        response = self._post_json(
            reverse("auth-register"),
            {
                "username": "prof_bob",
                "email": "bob@university.edu",
                "first_name": "Bob",
                "last_name": "Karim",
                "role": "instructor",
                "department": "CSE",
                "designation": "Assistant Professor",
                "password": "StrongPassword!123",
                "password_confirm": "StrongPassword!123",
            },
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertTrue(data["pending_approval"])
        self.assertEqual(data["user"]["approval_status"], User.ApprovalStatus.PENDING)
        self.assertFalse(data["user"]["is_active"])

        # Should not be auto-logged in
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 401)

        # Should be blocked from logging in while pending
        login_response = self._post_json(
            reverse("auth-login"),
            {"identifier": "bob@university.edu", "password": "StrongPassword!123"},
        )
        self.assertEqual(login_response.status_code, 403)
        self.assertIn("pending", login_response.json()["error"].lower())

        # Once approved by admin, login succeeds
        user = User.objects.get(username="prof_bob")
        user.approval_status = User.ApprovalStatus.APPROVED
        user.is_active = True
        user.save()

        approved_login = self._post_json(
            reverse("auth-login"),
            {"identifier": "bob@university.edu", "password": "StrongPassword!123"},
        )
        self.assertEqual(approved_login.status_code, 200)
        self.assertEqual(approved_login.json()["user"]["role"], User.Role.INSTRUCTOR)

    def test_cannot_self_register_as_admin(self):
        response = self._post_json(
            reverse("auth-register"),
            {
                "username": "sneaky",
                "email": "sneaky@university.edu",
                "first_name": "Sneaky",
                "last_name": "User",
                "role": "admin",
                "password": "StrongPassword!123",
                "password_confirm": "StrongPassword!123",
            },
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("role", response.json()["errors"])
        self.assertFalse(User.objects.filter(username="sneaky").exists())

    def test_login_and_logout_with_email_or_username(self):
        User.objects.create_user(
            username="student1",
            email="student1@university.edu",
            password="StrongPassword!123",
            first_name="Sadia",
            last_name="Islam",
            role=User.Role.STUDENT,
        )

        # Wrong password should return 401
        bad = self._post_json(
            reverse("auth-login"),
            {"identifier": "student1@university.edu", "password": "wrong-password"},
        )
        self.assertEqual(bad.status_code, 401)

        # Login with email
        ok_email = self._post_json(
            reverse("auth-login"),
            {"identifier": "STUDENT1@university.edu", "password": "StrongPassword!123"},
        )
        self.assertEqual(ok_email.status_code, 200)

        # Logout clears session
        logout_resp = self.client.post(reverse("auth-logout"))
        self.assertEqual(logout_resp.status_code, 200)
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 401)

        # Login with username
        ok_user = self._post_json(
            reverse("auth-login"),
            {"identifier": "student1", "password": "StrongPassword!123"},
        )
        self.assertEqual(ok_user.status_code, 200)

    def test_deactivated_user_cannot_log_in(self):
        User.objects.create_user(
            username="inactive_u",
            email="inactive@university.edu",
            password="StrongPassword!123",
            role=User.Role.STUDENT,
            is_active=False,
        )

        # Wrong password still returns generic 401 (no status leak)
        wrong = self._post_json(
            reverse("auth-login"),
            {"identifier": "inactive@university.edu", "password": "wrong"},
        )
        self.assertEqual(wrong.status_code, 401)

        # Correct password returns 403 deactivated message
        right = self._post_json(
            reverse("auth-login"),
            {"identifier": "inactive@university.edu", "password": "StrongPassword!123"},
        )
        self.assertEqual(right.status_code, 403)
        self.assertIn("deactivated", right.json()["error"].lower())

    def test_rejected_instructor_cannot_log_in(self):
        User.objects.create_user(
            username="rej_inst",
            email="rej@university.edu",
            password="StrongPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.REJECTED,
            is_active=False,
        )
        resp = self._post_json(
            reverse("auth-login"),
            {"identifier": "rej@university.edu", "password": "StrongPassword!123"},
        )
        self.assertEqual(resp.status_code, 403)
        self.assertIn("rejected", resp.json()["error"].lower())

    def test_create_superuser_sets_admin_role(self):
        admin = User.objects.create_superuser(
            username="rootadmin",
            email="admin@university.edu",
            password="AdminPassword!123",
        )
        self.assertEqual(admin.role, User.Role.ADMIN)
        self.assertEqual(admin.approval_status, User.ApprovalStatus.APPROVED)
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
