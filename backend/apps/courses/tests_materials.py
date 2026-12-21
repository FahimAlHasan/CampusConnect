"""Automated tests for course material uploads, validation, downloads, and deletion."""

import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse

from apps.accounts.models import User
from apps.courses.models import Course, CourseMaterial, Enrollment


class CourseMaterialTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.admin = User.objects.create_superuser(
            username="m_admin",
            email="m_admin@university.edu",
            password="AdminPassword!123",
        )
        self.instructor_a = User.objects.create_user(
            username="m_inst_a",
            email="m_inst_a@university.edu",
            password="InstPassword!123",
            first_name="Dr. Sara",
            last_name="Alam",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.instructor_b = User.objects.create_user(
            username="m_inst_b",
            email="m_inst_b@university.edu",
            password="InstPassword!123",
            role=User.Role.INSTRUCTOR,
            approval_status=User.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.enrolled_student = User.objects.create_user(
            username="m_stu_in",
            email="m_stu_in@university.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="m_stu_out",
            email="m_stu_out@university.edu",
            password="StudentPassword!123",
            role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            title="Computer Networks",
            code="CSE401",
            instructor=self.instructor_a,
            created_by=self.instructor_a,
            semester="Fall",
            academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.enrolled_student)

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _pdf(self, name="lecture1.pdf", content=b"%PDF-1.4 lecture notes"):
        return SimpleUploadedFile(name, content, content_type="application/pdf")

    def test_upload_list_download_and_delete_material(self):
        self.client.force_login(self.instructor_a)
        upload = self.client.post(
            reverse("course-materials", args=[self.course.id]),
            {
                "title": "Week 1 Slides",
                "description": "OSI & TCP/IP overview",
                "file": self._pdf(),
            },
        )
        self.assertEqual(upload.status_code, 201)
        mat = upload.json()["material"]
        self.assertEqual(mat["original_filename"], "lecture1.pdf")

        # Enrolled student can list & download
        self.client.force_login(self.enrolled_student)
        list_resp = self.client.get(reverse("course-materials", args=[self.course.id]))
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(list_resp.json()["count"], 1)

        dl_resp = self.client.get(reverse("course-material-download", args=[self.course.id, mat["id"]]))
        self.assertEqual(dl_resp.status_code, 200)
        self.assertEqual(dl_resp["X-Content-Type-Options"], "nosniff")
        self.assertIn("attachment", dl_resp["Content-Disposition"])
        self.assertTrue(dl_resp.getvalue().startswith(b"%PDF-1.4"))

        # Enrolled student cannot delete
        self.assertEqual(
            self.client.delete(reverse("course-material-delete", args=[self.course.id, mat["id"]])).status_code,
            403,
        )

        # Instructor can delete
        self.client.force_login(self.instructor_a)
        del_resp = self.client.delete(reverse("course-material-delete", args=[self.course.id, mat["id"]]))
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(CourseMaterial.objects.filter(course=self.course).count(), 0)

    def test_material_validation_rejects_bad_extension_and_oversize(self):
        self.client.force_login(self.instructor_a)

        bad_ext = SimpleUploadedFile("script.exe", b"MZ", content_type="application/octet-stream")
        resp_ext = self.client.post(
            reverse("course-materials", args=[self.course.id]),
            {"title": "Bad File", "file": bad_ext},
        )
        self.assertEqual(resp_ext.status_code, 400)
        self.assertIn("file", resp_ext.json()["errors"])

        too_big = SimpleUploadedFile(
            "huge.pdf",
            b"0" * (15 * 1024 * 1024 + 10),
            content_type="application/pdf",
        )
        resp_big = self.client.post(
            reverse("course-materials", args=[self.course.id]),
            {"title": "Huge PDF", "file": too_big},
        )
        self.assertEqual(resp_big.status_code, 400)
        self.assertIn("file", resp_big.json()["errors"])

    def test_unenrolled_student_and_other_instructor_blocked(self):
        self.client.force_login(self.instructor_a)
        upload = self.client.post(
            reverse("course-materials", args=[self.course.id]),
            {"title": "Syllabus", "file": self._pdf("syllabus.pdf")},
        )
        mat_id = upload.json()["material"]["id"]

        # Unenrolled student blocked from list and download
        self.client.force_login(self.other_student)
        self.assertEqual(self.client.get(reverse("course-materials", args=[self.course.id])).status_code, 403)
        self.assertEqual(
            self.client.get(reverse("course-material-download", args=[self.course.id, mat_id])).status_code,
            403,
        )

        # Unrelated instructor blocked from list, upload, download, delete
        self.client.force_login(self.instructor_b)
        self.assertEqual(self.client.get(reverse("course-materials", args=[self.course.id])).status_code, 403)
        self.assertEqual(
            self.client.post(
                reverse("course-materials", args=[self.course.id]),
                {"title": "Unauthorized", "file": self._pdf()},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(reverse("course-material-delete", args=[self.course.id, mat_id])).status_code,
            403,
        )

        # Admin can list and download
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get(reverse("course-materials", args=[self.course.id])).status_code, 200)
        admin_dl = self.client.get(reverse("course-material-download", args=[self.course.id, mat_id]))
        self.assertEqual(admin_dl.status_code, 200)
        self.assertTrue(admin_dl.getvalue().startswith(b"%PDF-1.4"))
