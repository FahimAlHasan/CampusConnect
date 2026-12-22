from datetime import timedelta
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment
from apps.courses.models import Course, CourseMaterial, Enrollment


class GlobalSearchTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()
        self.admin = User.objects.create_superuser(
            username="search_admin", email="search_admin@example.edu", password="AdminPassword!123"
        )
        self.instructor = User.objects.create_user(
            username="search_instructor", email="search_instructor@example.edu",
            password="InstructorPassword!123", role=User.Role.INSTRUCTOR,
        )
        self.student = User.objects.create_user(
            username="search_student", email="search_student@example.edu",
            password="StudentPassword!123", role=User.Role.STUDENT,
        )
        self.other_student = User.objects.create_user(
            username="search_other", email="search_other@example.edu",
            password="StudentPassword!123", role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(
            code="SRCH101", title="Searchable Course", description="needle course description",
            instructor=self.instructor, created_by=self.instructor,
            semester="Fall", academic_year="2026",
        )
        self.private_course = Course.objects.create(
            code="HIDE202", title="Private Course", instructor=self.instructor,
            created_by=self.instructor, semester="Fall", academic_year="2026",
        )
        Enrollment.objects.create(course=self.course, student=self.student)
        self.assignment = Assignment.objects.create(
            course=self.course, title="Needle Assignment", description="Find the topic",
            deadline=timezone.now() + timedelta(days=2), created_by=self.instructor,
        )
        self.private_assignment = Assignment.objects.create(
            course=self.private_course, title="Needle Private Assignment",
            deadline=timezone.now() + timedelta(days=3), created_by=self.instructor,
        )
        Announcement.objects.create(course=None, title="Needle University Update", content="needle news")
        Announcement.objects.create(
            course=self.private_course, title="Needle Private Announcement", content="private details"
        )
        CourseMaterial.objects.create(
            course=self.course, title="Needle Lecture Notes", description="Topic notes",
            file=SimpleUploadedFile("notes.pdf", b"pdf", content_type="application/pdf"),
            original_filename="notes.pdf", file_size=3, uploaded_by=self.instructor,
        )
        CourseMaterial.objects.create(
            course=self.private_course, title="Needle Private Material", description="Private",
            file=SimpleUploadedFile("private.pdf", b"pdf", content_type="application/pdf"),
            original_filename="private.pdf", file_size=3, uploaded_by=self.instructor,
        )

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def test_student_finds_all_types_only_within_visible_scope(self):
        self.client.force_login(self.student)
        response = self.client.get(reverse("global-search"), {"q": "needle"})

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data["results"]["courses"]), 1)
        self.assertEqual([item["title"] for item in data["results"]["assignments"]], ["Needle Assignment"])
        self.assertEqual([item["title"] for item in data["results"]["announcements"]], ["Needle University Update"])
        self.assertEqual([item["title"] for item in data["results"]["materials"]], ["Needle Lecture Notes"])
        self.assertEqual(data["count"], 4)

    def test_instructor_and_admin_can_search_their_authorized_content(self):
        self.client.force_login(self.instructor)
        instructor_data = self.client.get(reverse("global-search"), {"q": "needle"}).json()
        self.assertIn("Needle Private Assignment", [item["title"] for item in instructor_data["results"]["assignments"]])
        self.assertIn("Needle Private Material", [item["title"] for item in instructor_data["results"]["materials"]])

        self.client.force_login(self.admin)
        admin_data = self.client.get(reverse("global-search"), {"q": "needle"}).json()
        self.assertIn("Needle Private Announcement", [item["title"] for item in admin_data["results"]["announcements"]])

    def test_requires_login_and_valid_query_length(self):
        response = self.client.get(reverse("global-search"), {"q": "needle"})
        self.assertEqual(response.status_code, 401)

        self.client.force_login(self.student)
        response = self.client.get(reverse("global-search"), {"q": "n"})
        self.assertEqual(response.status_code, 400)
        response = self.client.get(reverse("global-search"), {"q": "x" * 101})
        self.assertEqual(response.status_code, 400)
