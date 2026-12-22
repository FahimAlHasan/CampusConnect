"""Tests for notification delivery, privacy, and read state."""

import json
import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


class NotificationTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()
        self.admin = User.objects.create_superuser(
            username="notify_admin", email="notify_admin@example.edu", password="AdminPassword!123"
        )
        self.instructor = User.objects.create_user(
            username="notify_inst", email="notify_inst@example.edu", password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="notify_student", email="notify_student@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="notify_other", email="notify_other@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Algorithms", code="CS310", instructor=self.instructor,
            created_by=self.instructor, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _create_assignment(self, deadline=None, title="Graph assignment"):
        return Assignment.objects.create(
            course=self.course,
            title=title,
            deadline=deadline or timezone.now() + timedelta(days=3),
            created_by=self.instructor,
        )

    def test_new_assignment_notifies_enrolled_students(self):
        self.client.force_login(self.instructor)
        response = self.client.post(
            reverse("assignments-list"),
            data=json.dumps({
                "course_id": self.course.id,
                "title": "Graph traversal",
                "deadline": (timezone.now() + timedelta(days=4)).isoformat(),
                "max_marks": "25",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        notification = Notification.objects.get(recipient=self.student)
        self.assertEqual(notification.notification_type, Notification.Type.ASSIGNMENT)
        self.assertIn(response.json()["assignment"]["id"].__str__(), notification.url)
        self.assertFalse(Notification.objects.filter(recipient=self.other_student).exists())

    def test_new_course_announcement_notifies_only_enrolled_students(self):
        self.client.force_login(self.instructor)
        response = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({
                "course_id": self.course.id,
                "title": "Room change",
                "content": "Meet in room 12.",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        notification = Notification.objects.get(recipient=self.student)
        self.assertEqual(notification.notification_type, Notification.Type.ANNOUNCEMENT)
        self.assertEqual(notification.url, "/announcements")
        self.assertFalse(Notification.objects.filter(recipient=self.other_student).exists())

    def test_platform_announcement_notifies_all_active_users(self):
        self.client.force_login(self.admin)
        response = self.client.post(
            reverse("announcements-list"),
            data=json.dumps({"title": "Platform notice", "content": "System update."}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Notification.objects.filter(notification_type=Notification.Type.ANNOUNCEMENT).count(), 4)

    def test_grade_creates_student_notification(self):
        assignment = self._create_assignment()
        submission = Submission.objects.create(
            assignment=assignment,
            student=self.student,
            file=SimpleUploadedFile("answer.pdf", b"answer", content_type="application/pdf"),
            original_filename="answer.pdf",
            file_size=6,
        )
        self.client.force_login(self.instructor)
        response = self.client.post(
            reverse("assignment-submission-grade", args=[assignment.id, submission.id]),
            data=json.dumps({"marks": "18", "feedback": "Good work."}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        notification = Notification.objects.get(recipient=self.student)
        self.assertEqual(notification.notification_type, Notification.Type.GRADE)
        self.assertEqual(notification.url, f"/assignments/{assignment.id}")

    def test_student_gets_one_upcoming_deadline_reminder(self):
        self._create_assignment(deadline=timezone.now() + timedelta(hours=12))
        self.client.force_login(self.student)
        url = reverse("notifications-list")
        first = self.client.get(url)
        second = self.client.get(url)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(Notification.objects.filter(recipient=self.student, notification_type=Notification.Type.DEADLINE).count(), 1)
        self.assertEqual(second.json()["unread_count"], 1)

    def test_notifications_are_private_and_can_be_marked_read_or_unread(self):
        own = Notification.objects.create(
            recipient=self.student,
            notification_type=Notification.Type.ANNOUNCEMENT,
            title="Your update",
            message="A private inbox item.",
            url="/announcements",
            dedupe_key="private-test-student",
        )
        other = Notification.objects.create(
            recipient=self.other_student,
            notification_type=Notification.Type.ANNOUNCEMENT,
            title="Other update",
            message="Not yours.",
            url="/announcements",
            dedupe_key="private-test-other",
        )

        self.client.force_login(self.student)
        listed = self.client.get(reverse("notifications-list")).json()
        self.assertEqual(listed["count"], 1)
        self.assertEqual(listed["notifications"][0]["id"], own.id)

        detail_url = reverse("notification-detail", args=[own.id])
        marked = self.client.patch(
            detail_url,
            data=json.dumps({"is_read": True}),
            content_type="application/json",
        )
        self.assertTrue(marked.json()["notification"]["is_read"])
        unread = self.client.patch(
            detail_url,
            data=json.dumps({"is_read": False}),
            content_type="application/json",
        )
        self.assertFalse(unread.json()["notification"]["is_read"])
        self.assertEqual(self.client.patch(reverse("notification-detail", args=[other.id]), data=json.dumps({"is_read": True}), content_type="application/json").status_code, 404)

        all_read = self.client.post(reverse("notifications-read-all"))
        self.assertEqual(all_read.json()["unread_count"], 0)
        self.assertTrue(Notification.objects.get(pk=own.id).is_read)
