"""Automated tests for course management and instructor assignment."""

import json

from django.test import TestCase
from django.urls import reverse

from apps.accounts.models import User
from apps.courses.models import Course


class CourseManagementTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="c_admin",
            email="c_admin@university.edu",
            password="AdminPassword!123",
            first_name="Sys",
            last_name="Admin",
        )
        self.instructor_a = User.objects.create_user(
            username="inst_a",
            email="inst_a@university.edu",
            password="InstPassword!123",
            first_name="Dr. Arif",
            last_name="Hossain",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.instructor_b = User.objects.create_user(
            username="inst_b",
            email="inst_b@university.edu",
            password="InstPassword!123",
            first_name="Dr. Liza",
            last_name="Begum",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.student = User.objects.create_user(
            username="c_student",
            email="c_student@university.edu",
            password="StudentPassword!123",
            first_name="Tanvir",
            last_name="Islam",
            role=User.Role.STUDENT,
        )
        self.course_a = Course.objects.create(
            title="Data Structures",
            code="CSE201",
            description="Trees, graphs, and complexity.",
            instructor=self.instructor_a,
            created_by=self.instructor_a,
            semester="Spring",
            academic_year="2026",
        )

    def _json(self, method, url, payload):
        return getattr(self.client, method)(
            url,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_instructor_creates_course_auto_assigned_and_code_generated(self):
        self.client.force_login(self.instructor_a)
        resp = self._json(
            "post",
            reverse("courses-list"),
            {
                "title": "Algorithms",
                "code": "cse301",
                "description": "Dynamic programming and greedy algorithms.",
                "semester": "Fall",
                "academic_year": "2026",
                "start_date": "2026-09-01",
                "end_date": "2026-12-15",
            },
        )
        self.assertEqual(resp.status_code, 201)
        course = resp.json()["course"]
        self.assertEqual(course["code"], "CSE301")
        self.assertEqual(course["instructor_id"], self.instructor_a.id)
        self.assertTrue(len(course["enrollment_code"]) >= 6)

    def test_duplicate_code_and_invalid_dates_rejected(self):
        self.client.force_login(self.instructor_a)
        resp = self._json(
            "post",
            reverse("courses-list"),
            {
                "title": "Duplicate",
                "code": "cse201",
                "semester": "Spring",
                "academic_year": "2026",
                "start_date": "2026-05-10",
                "end_date": "2026-05-01",
            },
        )
        self.assertEqual(resp.status_code, 400)
        errors = resp.json()["errors"]
        self.assertIn("code", errors)
        self.assertIn("end_date", errors)

    def test_student_cannot_create_modify_or_see_enrollment_code(self):
        self.client.force_login(self.student)

        list_resp = self.client.get(reverse("courses-list"))
        self.assertEqual(list_resp.status_code, 200)
        courses = list_resp.json()["courses"]
        self.assertEqual(len(courses), 1)
        self.assertNotIn("enrollment_code", courses[0])

        create_resp = self._json(
            "post",
            reverse("courses-list"),
            {"title": "Hack 101", "code": "HACK101", "semester": "Spring", "academic_year": "2026"},
        )
        self.assertEqual(create_resp.status_code, 403)

        upd_resp = self._json(
            "patch",
            reverse("course-detail", args=[self.course_a.id]),
            {"title": "Hijacked"},
        )
        self.assertEqual(upd_resp.status_code, 403)

        del_resp = self.client.delete(reverse("course-detail", args=[self.course_a.id]))
        self.assertEqual(del_resp.status_code, 403)

    def test_instructor_cannot_access_or_edit_other_instructors_course(self):
        self.client.force_login(self.instructor_b)

        list_resp = self.client.get(reverse("courses-list"))
        self.assertEqual(len(list_resp.json()["courses"]), 0)

        detail_resp = self.client.get(reverse("course-detail", args=[self.course_a.id]))
        self.assertEqual(detail_resp.status_code, 403)

        patch_resp = self._json(
            "patch",
            reverse("course-detail", args=[self.course_a.id]),
            {"title": "Unauthorized Edit"},
        )
        self.assertEqual(patch_resp.status_code, 403)

    def test_admin_can_assign_and_reassign_instructor_and_list_instructors(self):
        self.client.force_login(self.admin)

        inst_resp = self.client.get(reverse("courses-instructors"))
        self.assertEqual(inst_resp.status_code, 200)
        self.assertEqual(len(inst_resp.json()["instructors"]), 2)

        reassign_resp = self._json(
            "patch",
            reverse("course-detail", args=[self.course_a.id]),
            {"instructor_id": self.instructor_b.id},
        )
        self.assertEqual(reassign_resp.status_code, 200)
        self.course_a.refresh_from_db()
        self.assertEqual(self.course_a.instructor_id, self.instructor_b.id)

        # Delete works for admin
        del_resp = self.client.delete(reverse("course-detail", args=[self.course_a.id]))
        self.assertEqual(del_resp.status_code, 200)
        self.assertFalse(Course.objects.filter(pk=self.course_a.id).exists())
