"""Tests for calendar visibility, event management, and event notifications."""

import json
from datetime import timedelta

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.assignments.models import Assignment
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


class AcademicCalendarTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="calendar_admin", email="calendar_admin@example.edu", password="AdminPassword!123"
        )
        self.instructor_a = User.objects.create_user(
            username="calendar_inst_a", email="calendar_inst_a@example.edu", password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.instructor_b = User.objects.create_user(
            username="calendar_inst_b", email="calendar_inst_b@example.edu", password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student_a = User.objects.create_user(
            username="calendar_student_a", email="calendar_student_a@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.student_b = User.objects.create_user(
            username="calendar_student_b", email="calendar_student_b@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course_a = Course.objects.create(
            title="Networks", code="NET310", instructor=self.instructor_a,
            created_by=self.instructor_a, semester="Fall", academic_year="2026",
        )
        self.course_b = Course.objects.create(
            title="Databases", code="DB310", instructor=self.instructor_b,
            created_by=self.instructor_b, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course_a, student=self.student_a)
        Enrollment.objects.create(course=self.course_b, student=self.student_b)

    def _event_payload(self, **extra):
        start = timezone.now() + timedelta(days=2)
        payload = {
            "title": "Midterm exam",
            "description": "Bring your student ID.",
            "event_type": "exam",
            "starts_at": start.isoformat(),
            "ends_at": (start + timedelta(hours=2)).isoformat(),
        }
        payload.update(extra)
        return payload

    def test_students_and_instructors_only_see_relevant_events_and_deadlines(self):
        global_event = CalendarEvent.objects.create(
            title="University closure", event_type="other",
            starts_at=timezone.now() + timedelta(days=5),
            ends_at=timezone.now() + timedelta(days=5, hours=2), created_by=self.admin,
        )
        own_event = CalendarEvent.objects.create(
            course=self.course_a, title="NET310 lab", event_type="class",
            starts_at=timezone.now() + timedelta(days=3),
            ends_at=timezone.now() + timedelta(days=3, hours=1), created_by=self.instructor_a,
        )
        other_event = CalendarEvent.objects.create(
            course=self.course_b, title="DB310 lab", event_type="class",
            starts_at=timezone.now() + timedelta(days=4),
            ends_at=timezone.now() + timedelta(days=4, hours=1), created_by=self.instructor_b,
        )
        assignment_a = Assignment.objects.create(
            course=self.course_a, title="Network report",
            deadline=timezone.now() + timedelta(days=6), created_by=self.instructor_a,
        )
        Assignment.objects.create(
            course=self.course_b, title="Database report",
            deadline=timezone.now() + timedelta(days=7), created_by=self.instructor_b,
        )
        url = reverse("calendar-events")

        self.client.force_login(self.student_a)
        student_events = self.client.get(url).json()["events"]
        student_titles = {event["title"] for event in student_events}
        self.assertEqual(student_titles, {"University closure", "NET310 lab", "Assignment deadline: Network report"})
        deadline = next(event for event in student_events if event["is_assignment_deadline"])
        self.assertEqual(deadline["url"], f"/assignments/{assignment_a.id}")
        self.assertNotIn(other_event.id, {event["id"] for event in student_events})

        self.client.force_login(self.instructor_a)
        instructor_events = self.client.get(url).json()["events"]
        instructor_titles = {event["title"] for event in instructor_events}
        self.assertIn("University closure", instructor_titles)
        self.assertIn("NET310 lab", instructor_titles)
        self.assertNotIn("DB310 lab", instructor_titles)

        self.client.force_login(self.admin)
        admin_events = self.client.get(url).json()["events"]
        self.assertIn(other_event.id, {event["id"] for event in admin_events})

    def test_instructor_creates_managed_course_event_and_enrolled_students_are_notified(self):
        self.client.force_login(self.instructor_a)
        response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps(self._event_payload(course_id=self.course_a.id)),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        event = response.json()["event"]
        self.assertEqual(event["course_code"], self.course_a.code)
        notification = Notification.objects.get(recipient=self.student_a)
        self.assertEqual(notification.notification_type, Notification.Type.EVENT)
        self.assertFalse(Notification.objects.filter(recipient=self.student_b).exists())

    def test_instructor_cannot_create_global_or_other_course_event(self):
        self.client.force_login(self.instructor_a)
        global_response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps(self._event_payload()),
            content_type="application/json",
        )
        self.assertEqual(global_response.status_code, 400)
        other_response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps(self._event_payload(course_id=self.course_b.id)),
            content_type="application/json",
        )
        self.assertEqual(other_response.status_code, 403)

    def test_admin_can_create_university_event_and_notify_platform_users(self):
        self.client.force_login(self.admin)
        response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps(self._event_payload()),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["event"]["is_university_wide"])
        self.assertEqual(Notification.objects.filter(notification_type=Notification.Type.EVENT).count(), 5)

    def test_event_validation_and_managed_edit_delete(self):
        self.client.force_login(self.instructor_a)
        invalid = self._event_payload(ends_at=(timezone.now() + timedelta(days=1)).isoformat())
        invalid_response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps({**invalid, "course_id": self.course_a.id}),
            content_type="application/json",
        )
        self.assertEqual(invalid_response.status_code, 400)
        self.assertIn("ends_at", invalid_response.json()["errors"])

        event = CalendarEvent.objects.create(
            course=self.course_a, title="Lab", event_type="class",
            starts_at=timezone.now() + timedelta(days=2),
            ends_at=timezone.now() + timedelta(days=2, hours=1), created_by=self.instructor_a,
        )
        detail = reverse("calendar-event-detail", args=[event.id])
        updated = self.client.patch(
            detail,
            data=json.dumps({"title": "Updated lab"}),
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["event"]["title"], "Updated lab")
        self.assertEqual(self.client.delete(detail).status_code, 200)
        self.assertFalse(CalendarEvent.objects.filter(pk=event.id).exists())

    def test_student_cannot_create_events(self):
        self.client.force_login(self.student_a)
        response = self.client.post(
            reverse("calendar-events"),
            data=json.dumps(self._event_payload(course_id=self.course_a.id)),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
