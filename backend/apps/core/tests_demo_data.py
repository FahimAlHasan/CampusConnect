import shutil
import tempfile
from io import StringIO

from django.core.management import call_command
from django.test import TestCase, override_settings

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, CourseMaterial, Enrollment
from apps.notifications.models import Notification


class DemoDataCommandTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def test_command_is_repeatable_and_password_reset_is_opt_in(self):
        call_command("seed_demo_data", stdout=StringIO())
        demo_student = User.objects.get(username="demo_student")
        demo_student.set_password("ChangedLocally123!")
        demo_student.save(update_fields=["password"])

        call_command("seed_demo_data", stdout=StringIO())
        demo_student.refresh_from_db()
        self.assertTrue(demo_student.check_password("ChangedLocally123!"))
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Course.objects.count(), 2)
        self.assertEqual(Enrollment.objects.count(), 4)
        self.assertEqual(Assignment.objects.count(), 2)
        self.assertEqual(Submission.objects.count(), 2)
        self.assertEqual(CourseMaterial.objects.count(), 2)
        self.assertEqual(Announcement.objects.count(), 3)
        self.assertEqual(CalendarEvent.objects.count(), 3)
        self.assertEqual(Notification.objects.count(), 2)

        call_command("seed_demo_data", "--reset-demo-passwords", stdout=StringIO())
        demo_student.refresh_from_db()
        self.assertTrue(demo_student.check_password("CampusStudentDemo123!"))
