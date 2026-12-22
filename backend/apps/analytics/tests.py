"""Tests for role-scoped academic analytics."""

from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, Enrollment
from apps.notifications.models import Notification


class AnalyticsTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="analytics_admin", email="analytics_admin@example.edu", password="AdminPassword!123"
        )
        self.instructor = User.objects.create_user(
            username="analytics_inst", email="analytics_inst@example.edu", password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.other_instructor = User.objects.create_user(
            username="analytics_other_inst", email="analytics_other_inst@example.edu", password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="analytics_student", email="analytics_student@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT, student_id="AN-001",
        )
        self.other_student = User.objects.create_user(
            username="analytics_other", email="analytics_other@example.edu", password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Algorithms", code="CS350", instructor=self.instructor,
            created_by=self.instructor, semester="Fall", academic_year="2026",
        )
        self.other_course = Course.objects.create(
            title="Databases", code="DB350", instructor=self.other_instructor,
            created_by=self.other_instructor, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)
        Enrollment.objects.create(course=self.course, student=self.other_student)
        self.assignment_a = Assignment.objects.create(
            course=self.course, title="Graph theory", deadline=timezone.now() + timedelta(days=2),
            max_marks=20, created_by=self.instructor,
        )
        self.assignment_b = Assignment.objects.create(
            course=self.course, title="Dynamic programming", deadline=timezone.now() + timedelta(days=4),
            max_marks=40, created_by=self.instructor,
        )
        self.assignment_other = Assignment.objects.create(
            course=self.other_course, title="SQL project", deadline=timezone.now() + timedelta(days=5),
            max_marks=10, created_by=self.other_instructor,
        )

    def _submission(self, assignment, student, marks=None):
        return Submission.objects.create(
            assignment=assignment,
            student=student,
            file=SimpleUploadedFile(f"{assignment.id}-{student.id}.pdf", b"work", content_type="application/pdf"),
            original_filename="work.pdf",
            file_size=4,
            marks=marks,
            graded_at=timezone.now() if marks is not None else None,
        )

    def test_student_receives_only_individual_course_performance(self):
        self._submission(self.assignment_a, self.student, marks="10")
        self._submission(self.assignment_b, self.student, marks="30")
        self._submission(self.assignment_a, self.other_student, marks="20")
        self._submission(self.assignment_other, self.other_student, marks="10")

        self.client.force_login(self.student)
        response = self.client.get(reverse("academic-analytics"))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["summary"]["assignment_count"], 2)
        self.assertEqual(data["summary"]["submitted_count"], 2)
        self.assertEqual(data["summary"]["completion_percentage"], 100)
        self.assertEqual(data["summary"]["average_percentage"], 62.5)
        self.assertEqual(len(data["courses"]), 1)
        self.assertEqual(data["courses"][0]["average_percentage"], 62.5)

    def test_instructor_metrics_and_student_rows_are_limited_to_managed_courses(self):
        self._submission(self.assignment_a, self.student, marks="10")
        self._submission(self.assignment_b, self.student, marks="30")
        self._submission(self.assignment_a, self.other_student, marks="20")
        self._submission(self.assignment_other, self.other_student, marks="10")
        self._submission(self.assignment_b, self.other_student)

        self.client.force_login(self.instructor)
        data = self.client.get(reverse("academic-analytics")).json()
        self.assertEqual(data["summary"]["course_count"], 1)
        self.assertEqual(data["summary"]["pending_submission_count"], 1)
        course = data["courses"][0]
        self.assertEqual(course["pending_submission_count"], 1)
        self.assertEqual(course["course_code"], self.course.code)
        self.assertEqual(course["average_percentage"], 75)
        self.assertEqual(course["highest_percentage"], 100)
        self.assertEqual(course["lowest_percentage"], 50)
        self.assertEqual(len(course["students"]), 2)
        self.assertNotIn(self.other_course.code, {row["course_code"] for row in data["courses"]})

    def test_admin_gets_platform_activity_counts(self):
        self._submission(self.assignment_a, self.student, marks="10")
        Announcement.objects.create(title="Welcome", content="Welcome to campus.", published_by=self.admin)
        CalendarEvent.objects.create(
            title="Orientation", starts_at=timezone.now() + timedelta(days=1),
            ends_at=timezone.now() + timedelta(days=1, hours=1), created_by=self.admin,
        )
        Notification.objects.create(
            recipient=self.student, notification_type=Notification.Type.ANNOUNCEMENT,
            title="Welcome", message="Welcome.", url="/announcements", dedupe_key="analytics-test",
        )

        self.client.force_login(self.admin)
        data = self.client.get(reverse("academic-analytics")).json()
        self.assertEqual(data["summary"]["users_total"], 5)
        self.assertEqual(data["summary"]["courses_total"], 2)
        self.assertEqual(data["summary"]["assignments"], 3)
        self.assertEqual(data["summary"]["submissions"], 1)
        self.assertEqual(data["summary"]["grading_percentage"], 100)
        self.assertEqual(data["summary"]["announcements"], 1)
        self.assertEqual(data["summary"]["calendar_events"], 1)

