"""Tests for assignment marks and instructor feedback."""

import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, Enrollment


class SubmissionGradingTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()
        self.instructor = User.objects.create_user(
            username="grade_inst",
            email="grade_inst@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.other_instructor = User.objects.create_user(
            username="grade_other_inst",
            email="grade_other_inst@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="grade_student",
            email="grade_student@example.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Data Structures",
            code="CS220",
            instructor=self.instructor,
            created_by=self.instructor,
            semester="Fall",
            academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)
        self.assignment = Assignment.objects.create(
            course=self.course,
            title="Trees exercise",
            deadline=timezone.now() + timedelta(days=1),
            max_marks=20,
            created_by=self.instructor,
        )
        self.submission = Submission.objects.create(
            assignment=self.assignment,
            student=self.student,
            file=SimpleUploadedFile("answer.pdf", b"answer", content_type="application/pdf"),
            original_filename="answer.pdf",
            file_size=6,
        )
        self.grade_url = reverse(
            "assignment-submission-grade",
            args=[self.assignment.id, self.submission.id],
        )

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def test_instructor_grades_and_student_sees_only_own_feedback(self):
        self.client.force_login(self.instructor)
        graded = self.client.post(
            self.grade_url,
            {"marks": "17.5", "feedback": "Good structure; explain the balancing step."},
            content_type="application/json",
        )
        self.assertEqual(graded.status_code, 200)
        self.assertEqual(graded.json()["submission"]["marks"], "17.50")

        self.client.force_login(self.student)
        own = self.client.get(reverse("assignment-submissions", args=[self.assignment.id]))
        self.assertEqual(own.status_code, 200)
        self.assertEqual(own.json()["submissions"][0]["feedback"], "Good structure; explain the balancing step.")
        self.assertEqual(own.json()["submissions"][0]["marks"], "17.50")
        self.assertEqual(self.client.post(self.grade_url, {"marks": "18"}).status_code, 403)

    def test_only_managing_instructor_can_grade(self):
        self.client.force_login(self.other_instructor)
        response = self.client.post(self.grade_url, {"marks": "15"})
        self.assertEqual(response.status_code, 403)
        self.assertIsNone(Submission.objects.get(pk=self.submission.pk).marks)

    def test_marks_must_be_numeric_and_within_assignment_maximum(self):
        self.client.force_login(self.instructor)
        for value in ("abc", "NaN", "-1", "20.01", "1.001"):
            with self.subTest(value=value):
                response = self.client.post(
                    self.grade_url,
                    {"marks": value},
                    content_type="application/json",
                )
                self.assertEqual(response.status_code, 400)

    def test_feedback_file_is_protected_and_can_be_removed(self):
        self.client.force_login(self.instructor)
        uploaded = SimpleUploadedFile("annotated.pdf", b"feedback", content_type="application/pdf")
        graded = self.client.post(
            self.grade_url,
            {"marks": "19", "feedback": "See notes.", "feedback_file": uploaded},
        )
        self.assertEqual(graded.status_code, 200)
        feedback_url = reverse(
            "assignment-feedback-download",
            args=[self.assignment.id, self.submission.id],
        )
        instructor_download = self.client.get(feedback_url)
        self.assertEqual(instructor_download.status_code, 200)

        self.client.force_login(self.student)
        feedback_download = self.client.get(feedback_url)
        self.assertEqual(feedback_download.status_code, 200)
        self.assertIn("attachment", feedback_download["Content-Disposition"])

    def test_instructor_can_remove_feedback_file(self):
        self.client.force_login(self.instructor)
        uploaded = SimpleUploadedFile("annotated.pdf", b"feedback", content_type="application/pdf")
        self.client.post(self.grade_url, {"marks": "19", "feedback_file": uploaded})
        submission = Submission.objects.get(pk=self.submission.pk)
        old_file_name = submission.feedback_file.name

        removed = self.client.post(
            self.grade_url,
            {"marks": "19", "feedback": "See notes.", "remove_feedback_file": "true"},
        )
        self.assertEqual(removed.status_code, 200)
        self.assertFalse(removed.json()["submission"]["feedback_download_url"])
        self.assertFalse(submission.feedback_file.storage.exists(old_file_name))
