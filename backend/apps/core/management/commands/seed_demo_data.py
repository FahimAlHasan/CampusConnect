"""Create repeatable, clearly named demo accounts and academic records."""

from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.academic_calendar.models import CalendarEvent
from apps.announcements.models import Announcement
from apps.assignments.models import Assignment, Submission
from apps.courses.models import Course, CourseMaterial, Enrollment
from apps.notifications.models import Notification


DEMO_PASSWORDS = {
    "demo_admin": "CampusAdminDemo123!",
    "demo_instructor": "CampusInstructorDemo123!",
    "demo_student": "CampusStudentDemo123!",
    "demo_student2": "CampusStudentDemo456!",
}


class Command(BaseCommand):
    help = "Create or reuse CampusConnect demo accounts and sample academic data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset-demo-passwords",
            action="store_true",
            help="Reset passwords for the named demo accounts to the documented values.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        reset_passwords = options["reset_demo_passwords"]
        users = {}
        credential_available = {}
        account_specs = [
            ("demo_admin", "Ari", "Admin", "admin", None, True),
            ("demo_instructor", "Iman", "Instructor", "instructor", None, False),
            ("demo_student", "Samira", "Student", "student", "DEMO-STU-001", False),
            ("demo_student2", "Rafi", "Student", "student", "DEMO-STU-002", False),
        ]

        for username, first_name, last_name, role, student_id, is_admin in account_specs:
            defaults = {
                "email": f"{username}@campusconnect.example",
                "first_name": first_name,
                "last_name": last_name,
                "role": role,
                "approval_status": User.ApprovalStatus.APPROVED,
                "is_active": True,
                "department": "Computer Science",
                "student_id": student_id,
                "designation": "Lecturer" if role == User.Role.INSTRUCTOR else "",
                "is_staff": is_admin,
                "is_superuser": is_admin,
            }
            user, created = User.objects.get_or_create(username=username, defaults=defaults)
            if not created and user.role != role:
                raise CommandError(
                    f"The reserved demo username '{username}' already belongs to a different role. "
                    "Rename that account or resolve it before seeding demo data."
                )
            if created or reset_passwords:
                user.set_password(DEMO_PASSWORDS[username])
                user.save(update_fields=["password"])
            credential_available[username] = created or reset_passwords
            users[username] = user

        instructor = users["demo_instructor"]
        admin = users["demo_admin"]
        students = [users["demo_student"], users["demo_student2"]]
        course_specs = [
            ("DEMO101", "Foundations of Computing", "Algorithms, data, and problem solving."),
            ("DEMO202", "Web Application Development", "Build and test full-stack web applications."),
        ]
        courses = []
        for code, title, description in course_specs:
            course, _ = Course.objects.get_or_create(
                code=code,
                defaults={
                    "title": title,
                    "description": description,
                    "instructor": instructor,
                    "created_by": admin,
                    "semester": "Spring",
                    "academic_year": str(timezone.localdate().year),
                    "start_date": timezone.localdate(),
                    "end_date": timezone.localdate() + timedelta(days=120),
                },
            )
            courses.append(course)
            for student in students:
                Enrollment.objects.get_or_create(course=course, student=student)

        for index, course in enumerate(courses, start=1):
            assignment, _ = Assignment.objects.get_or_create(
                course=course,
                title=f"Demo assignment {index}",
                defaults={
                    "description": f"Practice assignment for {course.code}.",
                    "instructions": "Submit your work as a single supported file.",
                    "deadline": timezone.now() + timedelta(days=7 + index),
                    "max_marks": 100,
                    "created_by": instructor,
                },
            )
            submission_text = f"Sample submission for {course.code}.\n"
            _, created = Submission.objects.get_or_create(
                assignment=assignment,
                student=students[0],
                defaults={
                    "file": SimpleUploadedFile(
                        f"{course.code.lower()}-sample.txt",
                        submission_text.encode(),
                        content_type="text/plain",
                    ),
                    "original_filename": f"{course.code.lower()}-sample.txt",
                    "file_size": len(submission_text.encode()),
                    "marks": 86 if index == 1 else 92,
                    "feedback": "Good work. Review the comments and keep practicing.",
                    "graded_by": instructor,
                    "graded_at": timezone.now(),
                },
            )
            if created:
                self.stdout.write(f"Created graded sample submission for {course.code}.")

            material_title = f"{course.code} course guide"
            CourseMaterial.objects.get_or_create(
                course=course,
                title=material_title,
                defaults={
                    "description": "A small sample text material for development and demos.",
                    "file": SimpleUploadedFile(
                        f"{course.code.lower()}-guide.txt",
                        f"Welcome to {course.title}.\n".encode(),
                        content_type="text/plain",
                    ),
                    "original_filename": f"{course.code.lower()}-guide.txt",
                    "file_size": len(f"Welcome to {course.title}.\n".encode()),
                    "uploaded_by": instructor,
                },
            )

        Announcement.objects.get_or_create(
            course=None,
            title="Welcome to the CampusConnect demo",
            defaults={
                "content": "This is sample platform-wide news for local development.",
                "published_by": admin,
            },
        )
        for course in courses:
            Announcement.objects.get_or_create(
                course=course,
                title=f"Welcome to {course.code}",
                defaults={
                    "content": f"This is a sample announcement for {course.title}.",
                    "published_by": instructor,
                },
            )

        now = timezone.now()
        event_specs = [
            (None, "CampusConnect demo orientation", CalendarEvent.Type.OTHER, admin),
            (courses[0], "Demo class session", CalendarEvent.Type.CLASS, instructor),
            (courses[1], "Demo course exam", CalendarEvent.Type.EXAM, instructor),
        ]
        for offset, (course, title, event_type, created_by) in enumerate(event_specs, start=1):
            CalendarEvent.objects.get_or_create(
                course=course,
                title=title,
                defaults={
                    "description": "Sample event created by the demo-data command.",
                    "event_type": event_type,
                    "starts_at": now + timedelta(days=offset, hours=10),
                    "ends_at": now + timedelta(days=offset, hours=11),
                    "created_by": created_by,
                },
            )

        for index, student in enumerate(students):
            Notification.objects.get_or_create(
                recipient=student,
                dedupe_key=f"demo-welcome:{student.id}",
                defaults={
                    "notification_type": Notification.Type.ANNOUNCEMENT,
                    "title": "Welcome to CampusConnect",
                    "message": "Your local demo account is ready to use.",
                    "url": "/student",
                    "read_at": now if index else None,
                },
            )

        self.stdout.write(self.style.SUCCESS("CampusConnect demo data is ready."))
        for username, password in DEMO_PASSWORDS.items():
            if credential_available[username]:
                self.stdout.write(f"{username}: {password}")
            else:
                self.stdout.write(f"{username}: existing password preserved")
        self.stdout.write("Use --reset-demo-passwords to restore documented values for existing demo accounts.")
        self.stdout.write("Use these demo accounts only in a local development database.")
