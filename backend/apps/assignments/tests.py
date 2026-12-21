"""Automated tests for assignment creation, rules, reference files, and permissions."""

import json
import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.assignments.models import Assignment
from apps.courses.models import Course, Enrollment


class AssignmentTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.admin = User.objects.create_superuser(
            username="a_admin",
            email="a_admin@university.edu",
            password="AdminPassword!123",
        )
        self.instructor_a = User.objects.create_user(
            username="a_inst_a",
            email="a_inst_a@university.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.instructor_b = User.objects.create_user(
            username="a_inst_b",
            email="a_inst_b@university.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.enrolled_student = User.objects.create_user(
            username="a_stu_in",
            email="a_stu_in@university.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="a_stu_out",
            email="a_stu_out@university.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Database Systems",
            code="CSE302",
            instructor=self.instructor_a,
            created_by=self.instructor_a,
            semester="Spring",
            academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.enrolled_student)

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _future_iso(self, days=7):
        return (timezone.now() + timedelta(days=days)).isoformat()

    def test_create_assignment_with_reference_file_and_download(self):
        self.client.force_login(self.instructor_a)
        ref_pdf = SimpleUploadedFile("prompt.pdf", b"%PDF-1.4 spec", content_type="application/pdf")
        resp = self.client.post(
            reverse("assignments-list"),
            {
                "course_id": self.course.id,
                "title": "ER Diagram Lab",
                "description": "Design a normalized schema.",
                "instructions": "Submit a single PDF.",
                "deadline": self._future_iso(5),
                "max_marks": "50",
                "allowed_extensions": "pdf, docx",
                "max_file_size_mb": "5",
                "allow_late_submission": "true",
                "reference_file": ref_pdf,
            },
        )
        self.assertEqual(resp.status_code, 201)
        data = resp.json()["assignment"]
        self.assertEqual(data["allowed_extension_list"], ["pdf", "docx"])
        self.assertTrue(data["allow_late_submission"])
        self.assertTrue(data["has_reference_file"])

        # Enrolled student can see and download reference file
        self.client.force_login(self.enrolled_student)
        list_resp = self.client.get(reverse("assignments-list"))
        self.assertEqual(list_resp.json()["count"], 1)

        dl = self.client.get(reverse("assignment-reference-download", args=[data["id"]]))
        self.assertEqual(dl.status_code, 200)
        self.assertIn("attachment", dl["Content-Disposition"])
        self.assertTrue(dl.getvalue().startswith(b"%PDF-1.4"))

    def test_assignment_validation_rejects_invalid_values(self):
        self.client.force_login(self.instructor_a)
        resp = self.client.post(
            reverse("assignments-list"),
            data=json.dumps(
                {
                    "course_id": self.course.id,
                    "title": "",
                    "deadline": "not-a-date",
                    "max_marks": -10,
                    "max_file_size_mb": 100,
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 400)
        errors = resp.json()["errors"]
        self.assertIn("title", errors)
        self.assertIn("deadline", errors)
        self.assertIn("max_marks", errors)
        self.assertIn("max_file_size_mb", errors)

    def test_permissions_enforce_enrollment_and_course_ownership(self):
        assignment = Assignment.objects.create(
            course=self.course,
            title="Homework 1",
            deadline=timezone.now() + timedelta(days=3),
            max_marks=20,
            created_by=self.instructor_a,
        )

        # Unenrolled student sees 0 assignments and gets 403 on detail
        self.client.force_login(self.other_student)
        self.assertEqual(self.client.get(reverse("assignments-list")).json()["count"], 0)
        self.assertEqual(self.client.get(reverse("assignment-detail", args=[assignment.id])).status_code, 403)

        # Enrolled student cannot create, edit, or delete
        self.client.force_login(self.enrolled_student)
        self.assertEqual(
            self.client.post(
                reverse("assignments-list"),
                data=json.dumps({"course_id": self.course.id, "title": "Hack", "deadline": self._future_iso()}),
                content_type="application/json",
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(
                reverse("assignment-detail", args=[assignment.id]),
                data=json.dumps({"title": "Hacked"}),
                content_type="application/json",
            ).status_code,
            403,
        )

        # Unrelated instructor cannot view or modify
        self.client.force_login(self.instructor_b)
        self.assertEqual(self.client.get(reverse("assignments-list")).json()["count"], 0)
        self.assertEqual(self.client.get(reverse("assignment-detail", args=[assignment.id])).status_code, 403)
        self.assertEqual(self.client.delete(reverse("assignment-detail", args=[assignment.id])).status_code, 403)

        # Admin can update and delete
        self.client.force_login(self.admin)
        upd = self.client.patch(
            reverse("assignment-detail", args=[assignment.id]),
            data=json.dumps({"allow_late_submission": True}),
            content_type="application/json",
        )
        self.assertEqual(upd.status_code, 200)
        self.assertTrue(upd.json()["assignment"]["allow_late_submission"])

        del_resp = self.client.delete(reverse("assignment-detail", args=[assignment.id]))
        self.assertEqual(del_resp.status_code, 200)
        self.assertFalse(Assignment.objects.filter(pk=assignment.id).exists())
