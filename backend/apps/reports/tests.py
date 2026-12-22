import csv
from datetime import timedelta
from io import StringIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, Enrollment
from apps.reports.views import _safe_cell


class ReportExportTests(TestCase):
    def setUp(self):
        self.instructor = User.objects.create_user(
            username="report_instructor", email="report_instructor@example.edu",
            password="InstructorPassword!123", role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="report_student", email="report_student@example.edu",
            password="StudentPassword!123", role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="report_other", email="report_other@example.edu",
            password="StudentPassword!123", role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            code="RP101", title="Report Writing", instructor=self.instructor,
            created_by=self.instructor, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)
        self.assignment = Assignment.objects.create(
            course=self.course, title="First paper", deadline=timezone.now() + timedelta(days=2),
            max_marks=20, created_by=self.instructor,
        )

    def _submit(self, student, marks):
        return Submission.objects.create(
            assignment=self.assignment, student=student,
            file=SimpleUploadedFile(f"{student.username}.pdf", b"work", content_type="application/pdf"),
            original_filename="work.pdf", file_size=4, marks=marks,
        )

    def test_student_csv_contains_only_own_course_and_submission_data(self):
        self._submit(self.student, 15)
        self._submit(self.other_student, 2)
        self.client.force_login(self.student)

        response = self.client.get(reverse("report-export"))
        content = response.content.decode("utf-8-sig")
        self.assertEqual(response.status_code, 200)
        self.assertIn("attachment; filename=\"campusconnect-student-report-", response["Content-Disposition"])
        self.assertIn("First paper", content)
        self.assertIn("75.0", content)
        self.assertNotIn("report_other", content)

    def test_instructor_csv_is_scoped_to_managed_courses(self):
        self._submit(self.student, 15)
        self.client.force_login(self.instructor)

        response = self.client.get(reverse("report-export"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("RP101", response.content.decode("utf-8-sig"))
        self.assertIn("First paper", response.content.decode("utf-8-sig"))

    def test_admin_csv_has_platform_summary_and_formula_safe_cells(self):
        admin = User.objects.create_superuser(
            username="report_admin", email="report_admin@example.edu", password="AdminPassword!123"
        )
        self.client.force_login(admin)

        response = self.client.get(reverse("report-export"))
        parsed = list(csv.reader(StringIO(response.content.decode("utf-8-sig"))))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(any(row[-2:] == ["Total", "1"] for row in parsed if row[0] == "Courses"))
        self.assertEqual(_safe_cell("=HYPERLINK(\"https://example.com\")"), "'=HYPERLINK(\"https://example.com\")")

    def test_report_requires_login_and_rejects_unsupported_format(self):
        response = self.client.get(reverse("report-export"))
        self.assertEqual(response.status_code, 401)

        self.client.force_login(self.student)
        response = self.client.get(reverse("report-export") + "?format=pdf")
        self.assertEqual(response.status_code, 400)
