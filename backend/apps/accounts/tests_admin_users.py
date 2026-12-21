"""Automated tests for administrator user management and instructor approvals."""

import json

from django.test import TestCase
from django.urls import reverse

from apps.accounts.models import User


class AdminUserManagementTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="admin_u",
            email="admin_u@university.edu",
            password="AdminPassword!123",
            first_name="Main",
            last_name="Admin",
        )
        self.student = User.objects.create_user(
            username="student_u",
            email="student_u@university.edu",
            password="StudentPassword!123",
            first_name="Rafi",
            last_name="Ahmed",
            role=User.Role.STUDENT,
            student_id="STU-3001",
            department="CSE",
        )
        self.pending_instructor = User.objects.create_user(
            username="pending_inst",
            email="pending@university.edu",
            password="InstructorPassword!123",
            first_name="Dr. Maya",
            last_name="Sen",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.PENDING,
            is_active=False,
            department="EEE",
            designation="Assistant Professor",
        )

    def _json_request(self, method, url, payload):
        func = getattr(self.client, method)
        return func(url, data=json.dumps(payload), content_type="application/json")

    def test_non_admins_cannot_access_admin_user_endpoints(self):
        # Unauthenticated -> 401
        self.assertEqual(self.client.get(reverse("admin-users-list")).status_code, 401)

        # Student -> 403
        self.client.force_login(self.student)
        self.assertEqual(self.client.get(reverse("admin-users-list")).status_code, 403)
        self.assertEqual(
            self.client.post(
                reverse("admin-user-approve", args=[self.pending_instructor.id])
            ).status_code,
            403,
        )

        # Approved instructor -> 403
        active_inst = User.objects.create_user(
            username="active_inst",
            email="active_inst@university.edu",
            password="InstructorPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.client.force_login(active_inst)
        self.assertEqual(self.client.get(reverse("admin-users-list")).status_code, 403)

    def test_list_filter_and_search_users(self):
        self.client.force_login(self.admin)

        resp = self.client.get(reverse("admin-users-list"))
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["summary"]["total"], 3)
        self.assertEqual(data["summary"]["pending_instructors"], 1)

        # Filter pending instructors
        pending_resp = self.client.get(
            reverse("admin-users-list"),
            {"role": "instructor", "approval_status": "pending"},
        )
        self.assertEqual(len(pending_resp.json()["users"]), 1)
        self.assertEqual(pending_resp.json()["users"][0]["username"], "pending_inst")

        # Search by student_id
        search_resp = self.client.get(reverse("admin-users-list"), {"q": "STU-3001"})
        self.assertEqual(len(search_resp.json()["users"]), 1)
        self.assertEqual(search_resp.json()["users"][0]["username"], "student_u")

    def test_admin_create_user_creates_approved_instructor(self):
        self.client.force_login(self.admin)
        resp = self._json_request(
            "post",
            reverse("admin-users-list"),
            {
                "username": "new_inst",
                "email": "new_inst@university.edu",
                "first_name": "Farhana",
                "last_name": "Chowdhury",
                "role": "instructor",
                "department": "CSE",
                "designation": "Lecturer",
                "password": "StrongPassword!789",
            },
        )
        self.assertEqual(resp.status_code, 201)
        user_data = resp.json()["user"]
        self.assertEqual(user_data["role"], User.Role.INSTRUCTOR)
        self.assertEqual(user_data["approval_status"], User.ApprovalStatus.APPROVED)
        self.assertTrue(user_data["is_active"])

    def test_approve_and_reject_instructor(self):
        self.client.force_login(self.admin)

        # Rejecting a student should fail with 400
        bad_resp = self.client.post(reverse("admin-user-reject", args=[self.student.id]))
        self.assertEqual(bad_resp.status_code, 400)

        # Approve pending instructor
        approve_resp = self.client.post(
            reverse("admin-user-approve", args=[self.pending_instructor.id])
        )
        self.assertEqual(approve_resp.status_code, 200)
        self.pending_instructor.refresh_from_db()
        self.assertEqual(self.pending_instructor.approval_status, User.ApprovalStatus.APPROVED)
        self.assertTrue(self.pending_instructor.is_active)

        # Instructor can now log in
        self.client.logout()
        login_resp = self._json_request(
            "post",
            reverse("auth-login"),
            {"identifier": "pending@university.edu", "password": "InstructorPassword!123"},
        )
        self.assertEqual(login_resp.status_code, 200)

        # Admin can reject instructor and deactivate login
        self.client.force_login(self.admin)
        reject_resp = self.client.post(
            reverse("admin-user-reject", args=[self.pending_instructor.id])
        )
        self.assertEqual(reject_resp.status_code, 200)
        self.pending_instructor.refresh_from_db()
        self.assertEqual(self.pending_instructor.approval_status, User.ApprovalStatus.REJECTED)
        self.assertFalse(self.pending_instructor.is_active)

    def test_admin_update_and_prevent_self_lockout(self):
        self.client.force_login(self.admin)

        # Admin cannot deactivate or demote self
        self_resp = self._json_request(
            "patch",
            reverse("admin-user-detail", args=[self.admin.id]),
            {"role": "student", "is_active": False},
        )
        self.assertEqual(self_resp.status_code, 400)
        errors = self_resp.json()["errors"]
        self.assertIn("role", errors)
        self.assertIn("is_active", errors)

        # Admin can update and deactivate another user
        upd_resp = self._json_request(
            "patch",
            reverse("admin-user-detail", args=[self.student.id]),
            {"department": "Software Engineering", "is_active": False},
        )
        self.assertEqual(upd_resp.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.department, "Software Engineering")
        self.assertFalse(self.student.is_active)

    def test_admin_reset_password(self):
        self.client.force_login(self.admin)

        mismatch = self._json_request(
            "post",
            reverse("admin-user-reset-password", args=[self.student.id]),
            {"new_password": "ResetPassword!123", "new_password_confirm": "Mismatch!456"},
        )
        self.assertEqual(mismatch.status_code, 400)

        ok_resp = self._json_request(
            "post",
            reverse("admin-user-reset-password", args=[self.student.id]),
            {"new_password": "ResetPassword!123", "new_password_confirm": "ResetPassword!123"},
        )
        self.assertEqual(ok_resp.status_code, 200)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password("ResetPassword!123"))
