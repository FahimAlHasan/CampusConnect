"""Tests for announcement publication permissions and visibility."""

import json

from django.test import TestCase
from django.urls import reverse

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.courses.models import Course, Enrollment


class AnnouncementTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="announce_admin",
            email="announce_admin@example.edu",
            password="AdminPassword!123",
        )
        self.instructor_a = User.objects.create_user(
            username="announce_inst_a",
            email="announce_inst_a@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.instructor_b = User.objects.create_user(
            username="announce_inst_b",
            email="announce_inst_b@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student_a = User.objects.create_user(
            username="announce_student_a",
            email="announce_student_a@example.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.student_b = User.objects.create_user(
            username="announce_student_b",
            email="announce_student_b@example.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course_a = Course.objects.create(
            title="Networks", code="NET300", instructor=self.instructor_a,
            created_by=self.instructor_a, semester="Fall", academic_year="2026",
        )
        self.course_b = Course.objects.create(
            title="Databases", code="DB300", instructor=self.instructor_b,
            created_by=self.instructor_b, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course_a, student=self.student_a)
        Enrollment.objects.create(course=self.course_b, student=self.student_b)

    def test_admin_can_publish_platform_wide_announcement_for_everyone(self):
        self.client.force_login(self.admin)
        response = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "Campus update", "content": "Library hours changed."}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["announcement"]["is_platform_wide"])

        for user in (self.student_a, self.student_b, self.instructor_a):
            with self.subTest(user=user.username):
                self.client.force_login(user)
                data = self.client.get(reverse("announcements-list")).json()
                self.assertEqual(data["count"], 1)
                self.assertEqual(data["announcements"][0]["title"], "Campus update")

    def test_instructor_can_publish_only_for_managed_course(self):
        self.client.force_login(self.instructor_a)
        own = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "Quiz date", "content": "Quiz is on Thursday.", "course_id": self.course_a.id}),
            content_type="application/json",
        )
        self.assertEqual(own.status_code, 201)

        platform = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "All users", "content": "Not allowed."}),
            content_type="application/json",
        )
        self.assertEqual(platform.status_code, 400)

        other_course = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "Other course", "content": "Not allowed.", "course_id": self.course_b.id}),
            content_type="application/json",
        )
        self.assertEqual(other_course.status_code, 403)

    def test_students_only_receive_platform_and_enrolled_course_announcements(self):
        course_announcement = Announcement.objects.create(
            course=self.course_a,
            title="NET300 notice",
            content="Bring your lab notes.",
            published_by=self.instructor_a,
        )
        Announcement.objects.create(
            course=self.course_b,
            title="DB300 notice",
            content="Bring your database notes.",
            published_by=self.instructor_b,
        )
        Announcement.objects.create(title="Platform notice", content="Welcome.", published_by=self.admin)

        self.client.force_login(self.student_a)
        data = self.client.get(reverse("announcements-list")).json()
        self.assertEqual(data["count"], 2)
        self.assertEqual({item["title"] for item in data["announcements"]}, {"NET300 notice", "Platform notice"})
        self.assertFalse(next(item for item in data["announcements"] if item["id"] == course_announcement.id)["can_manage"])

    def test_course_announcement_edit_and_delete_are_limited_to_course_manager(self):
        announcement = Announcement.objects.create(
            course=self.course_a,
            title="Original",
            content="Original content.",
            published_by=self.instructor_a,
        )
        detail_url = reverse("announcement-detail", args=[announcement.id])

        self.client.force_login(self.instructor_b)
        self.assertEqual(self.client.patch(detail_url, data=json.dumps({"title": "Changed"}), content_type="application/json").status_code, 403)
        self.assertEqual(self.client.delete(detail_url).status_code, 403)

        self.client.force_login(self.instructor_a)
        updated = self.client.patch(
            detail_url,
            data=json.dumps({"title": "Updated", "content": "Updated content."}),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["announcement"]["title"], "Updated")
        self.assertEqual(self.client.delete(detail_url).status_code, 200)
        self.assertFalse(Announcement.objects.filter(pk=announcement.id).exists())

    def test_student_cannot_publish_announcements(self):
        self.client.force_login(self.student_a)
        response = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "Fake", "content": "Attempt."}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
