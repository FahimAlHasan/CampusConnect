"""Tests for submission uploads, replacement rules, and private access."""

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


class SubmissionTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.instructor = User.objects.create_user(
            username="submit_inst",
            email="submit_inst@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.other_instructor = User.objects.create_user(
            username="submit_other_inst",
            email="submit_other_inst@example.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="submit_student",
            email="submit_student@example.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="submit_other_student",
            email="submit_other_student@example.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Software Engineering",
            code="SE401",
            instructor=self.instructor,
            created_by=self.instructor,
            semester="Fall",
            academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)
        self.assignment = Assignment.objects.create(
            course=self.course,
            title="Project proposal",
            deadline=timezone.now() + timedelta(days=1),
            allowed_extensions="pdf,txt",
            max_file_size_mb=1,
            created_by=self.instructor,
        )

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _upload(self, filename="proposal.pdf", data=b"first version"):
        return SimpleUploadedFile(filename, data, content_type="application/pdf")

    def test_student_submits_and_replaces_file_before_deadline(self):
        self.client.force_login(self.student)
        url = reverse("assignment-submissions", args=[self.assignment.id])

        first = self.client.post(url, {"file": self._upload()})
        self.assertEqual(first.status_code, 201)
        first_id = first.json()["submission"]["id"]
        old_file_name = Submission.objects.get(pk=first_id).file.name

        listed = self.client.get(url)
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["count"], 1)
        self.assertEqual(listed.json()["submissions"][0]["student_id"], self.student.id)

        replacement = self.client.post(url, {"file": self._upload("updated.pdf", b"new version")})
        self.assertEqual(replacement.status_code, 200)
        self.assertEqual(Submission.objects.filter(assignment=self.assignment, student=self.student).count(), 1)
        self.assertEqual(replacement.json()["submission"]["original_filename"], "updated.pdf")
        self.assertFalse(Submission.objects.get(pk=first_id).file.storage.exists(old_file_name))

    def test_submission_file_validation_and_enrollment_permissions(self):
        self.client.force_login(self.student)
        url = reverse("assignment-submissions", args=[self.assignment.id])

        invalid_type = self.client.post(url, {"file": self._upload("script.exe")})
        self.assertEqual(invalid_type.status_code, 400)

        too_large = self.client.post(url, {"file": self._upload("large.pdf", b"x" * (1024 * 1024 + 1))})
        self.assertEqual(too_large.status_code, 400)

        self.client.force_login(self.other_student)
        self.assertEqual(self.client.get(url).status_code, 403)
        self.assertEqual(self.client.post(url, {"file": self._upload()}).status_code, 403)

    def test_only_course_manager_can_list_and_download_submissions(self):
        submission = Submission.objects.create(
            assignment=self.assignment,
            student=self.student,
            file=self._upload(),
            original_filename="proposal.pdf",
            file_size=13,
        )
        list_url = reverse("assignment-submissions", args=[self.assignment.id])
        download_url = reverse(
            "assignment-submission-download",
            args=[self.assignment.id, submission.id],
        )

        self.client.force_login(self.instructor)
        self.assertEqual(self.client.get(list_url).json()["count"], 1)
        download = self.client.get(download_url)
        self.assertEqual(download.status_code, 200)
        self.assertIn("attachment", download["Content-Disposition"])

        self.client.force_login(self.other_instructor)
        self.assertEqual(self.client.get(list_url).status_code, 403)
        self.assertEqual(self.client.get(download_url).status_code, 403)

        Enrollment.objects.create(course=self.course, student=self.other_student)
        self.client.force_login(self.other_student)
        own_list = self.client.get(list_url)
        self.assertEqual(own_list.status_code, 200)
        self.assertEqual(own_list.json()["count"], 0)
        self.assertEqual(self.client.get(download_url).status_code, 403)

        self.client.force_login(self.student)
        self.assertEqual(self.client.get(download_url).status_code, 200)

    def test_late_submission_requires_assignment_setting(self):
        self.assignment.deadline = timezone.now() - timedelta(minutes=1)
        self.assignment.allow_late_submission = False
        self.assignment.save()
        url = reverse("assignment-submissions", args=[self.assignment.id])

        self.client.force_login(self.student)
        blocked = self.client.post(url, {"file": self._upload()})
        self.assertEqual(blocked.status_code, 400)

        self.assignment.allow_late_submission = True
        self.assignment.save(update_fields=["allow_late_submission"])
        accepted = self.client.post(url, {"file": self._upload()})
        self.assertEqual(accepted.status_code, 201)
        self.assertTrue(accepted.json()["submission"]["is_late"])

