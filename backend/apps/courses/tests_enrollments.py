"""Automated tests for course enrollments and enrollment codes."""

import json

from django.test import TestCase
from django.urls import reverse

from apps.accounts.models import User
from apps.courses.models import Course, Enrollment


class CourseEnrollmentTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="e_admin",
            email="e_admin@university.edu",
            password="AdminPassword!123",
        )
        self.instructor_a = User.objects.create_user(
            username="e_inst_a",
            email="e_inst_a@university.edu",
            password="InstPassword!123",
            first_name="Dr. A",
            last_name="Teacher",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.instructor_b = User.objects.create_user(
            username="e_inst_b",
            email="e_inst_b@university.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.student_1 = User.objects.create_user(
            username="e_stu_1",
            email="e_stu_1@university.edu",
            password="StudentPassword!123",
            first_name="Nila",
            last_name="Das",
            role=User.Role.STUDENT,
            student_id="STU-4001",
        )
        self.student_2 = User.objects.create_user(
            username="e_stu_2",
            email="e_stu_2@university.edu",
            password="StudentPassword!123",
            first_name="Rohan",
            last_name="Mia",
            role=User.Role.STUDENT,
            student_id="STU-4002",
        )
        self.course = Course.objects.create(
            title="Operating Systems",
            code="CSE310",
            instructor=self.instructor_a,
            created_by=self.instructor_a,
            semester="Spring",
            academic_year="2026",
        )

    def _post_json(self, url, payload):
        return self.client.post(url, data=json.dumps(payload), content_type="application/json")

    def test_student_enroll_by_code_and_duplicate_blocked(self):
        self.client.force_login(self.student_1)

        # Invalid code -> 404
        bad = self._post_json(reverse("courses-enroll-code"), {"enrollment_code": "INVALID9"})
        self.assertEqual(bad.status_code, 404)

        # Valid code (case-insensitive) -> 201
        ok = self._post_json(
            reverse("courses-enroll-code"),
            {"enrollment_code": self.course.enrollment_code.lower()},
        )
        self.assertEqual(ok.status_code, 201)
        self.assertTrue(ok.json()["course"]["is_enrolled"])

        # Duplicate enroll -> 400
        dup = self._post_json(
            reverse("courses-enroll-code"),
            {"enrollment_code": self.course.enrollment_code},
        )
        self.assertEqual(dup.status_code, 400)

        # Enrolled filter works on course list
        enrolled_list = self.client.get(reverse("courses-list"), {"enrolled_only": "true"})
        self.assertEqual(enrolled_list.json()["count"], 1)

    def test_inactive_course_blocks_self_enrollment(self):
        self.course.is_active = False
        self.course.save(update_fields=["is_active"])
        self.client.force_login(self.student_1)
        resp = self._post_json(
            reverse("courses-enroll-code"),
            {"enrollment_code": self.course.enrollment_code},
        )
        self.assertEqual(resp.status_code, 400)

    def test_regenerate_code_invalidates_old_code(self):
        old_code = self.course.enrollment_code
        self.client.force_login(self.instructor_a)

        regen = self.client.post(reverse("course-regenerate-code", args=[self.course.id]))
        self.assertEqual(regen.status_code, 200)
        new_code = regen.json()["enrollment_code"]
        self.assertNotEqual(new_code, old_code)

        # Student cannot enroll using old code, can enroll with new code
        self.client.force_login(self.student_1)
        self.assertEqual(
            self._post_json(reverse("courses-enroll-code"), {"enrollment_code": old_code}).status_code,
            404,
        )
        self.assertEqual(
            self._post_json(reverse("courses-enroll-code"), {"enrollment_code": new_code}).status_code,
            201,
        )

    def test_instructor_manual_enroll_list_and_remove_student(self):
        self.client.force_login(self.instructor_a)

        # Available students lists both students initially
        avail = self.client.get(reverse("courses-available-students"), {"course_id": self.course.id})
        self.assertEqual(len(avail.json()["students"]), 2)

        # Enroll student_2 by ID
        add_resp = self._post_json(
            reverse("course-students", args=[self.course.id]),
            {"student_id": self.student_2.id},
        )
        self.assertEqual(add_resp.status_code, 201)
        self.assertEqual(add_resp.json()["enrollment"]["method"], Enrollment.Method.INSTRUCTOR)

        # Duplicate manual enroll -> 400
        dup_resp = self._post_json(
            reverse("course-students", args=[self.course.id]),
            {"identifier": "STU-4002"},
        )
        self.assertEqual(dup_resp.status_code, 400)

        # List enrolled students
        list_resp = self.client.get(reverse("course-students", args=[self.course.id]))
        self.assertEqual(list_resp.json()["count"], 1)

        # Remove student
        rem_resp = self.client.delete(
            reverse("course-student-remove", args=[self.course.id, self.student_2.id])
        )
        self.assertEqual(rem_resp.status_code, 200)
        self.assertEqual(Enrollment.objects.filter(course=self.course).count(), 0)

    def test_permissions_block_unauthorized_enrollment_management(self):
        # Student cannot list/add/remove students or regenerate code
        self.client.force_login(self.student_1)
        self.assertEqual(self.client.get(reverse("course-students", args=[self.course.id])).status_code, 403)
        self.assertEqual(self.client.post(reverse("course-regenerate-code", args=[self.course.id])).status_code, 403)

        # Unrelated instructor cannot manage this course's students
        self.client.force_login(self.instructor_b)
        self.assertEqual(self.client.get(reverse("course-students", args=[self.course.id])).status_code, 403)
        self.assertEqual(self.client.post(reverse("course-regenerate-code", args=[self.course.id])).status_code, 403)

        # Admin can enroll student
        self.client.force_login(self.admin)
        resp = self._post_json(
            reverse("course-students", args=[self.course.id]),
            {"student_id": self.student_1.id},
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.json()["enrollment"]["method"], Enrollment.Method.ADMIN)
