"""Automated tests for profile management, avatar uploads, and password changes."""

import io
import json
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image

from apps.accounts.models import User


def make_test_image(name="avatar.png", fmt="PNG", size=(64, 64)):
    buffer = io.BytesIO()
    img = Image.new("RGB", size, color=(37, 99, 235))
    img.save(buffer, format=fmt)
    buffer.seek(0)
    content_type = "image/png" if fmt == "PNG" else "image/jpeg"
    return SimpleUploadedFile(name, buffer.read(), content_type=content_type)


class ProfileTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.student = User.objects.create_user(
            username="student_p",
            email="student_p@university.edu",
            password="InitialPassword!123",
            first_name="Nadia",
            last_name="Khan",
            role=User.Role.STUDENT,
            student_id="STU-2001",
            department="CSE",
            semester="4th",
        )
        self.other_user = User.objects.create_user(
            username="other_p",
            email="other_p@university.edu",
            password="OtherPassword!123",
            first_name="Tariq",
            last_name="Hasan",
            role=User.Role.STUDENT,
            student_id="STU-2002",
        )

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _login_student(self):
        self.client.force_login(self.student)

    def test_profile_requires_authentication(self):
        resp = self.client.get(reverse("profile-detail"))
        self.assertEqual(resp.status_code, 401)

    def test_update_profile_and_block_role_tampering(self):
        self._login_student()
        resp = self.client.patch(
            reverse("profile-detail"),
            data=json.dumps(
                {
                    "first_name": "Nadia Updated",
                    "phone": "+8801700000000",
                    "semester": "5th",
                    "role": "admin",
                    "is_staff": True,
                    "approval_status": "rejected",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.first_name, "Nadia Updated")
        self.assertEqual(self.student.phone, "+8801700000000")
        self.assertEqual(self.student.semester, "5th")
        # Protected fields must never change via profile update
        self.assertEqual(self.student.role, User.Role.STUDENT)
        self.assertFalse(self.student.is_staff)
        self.assertEqual(self.student.approval_status, User.ApprovalStatus.APPROVED)

    def test_update_profile_rejects_duplicate_email_and_student_id(self):
        self._login_student()
        resp = self.client.patch(
            reverse("profile-detail"),
            data=json.dumps(
                {
                    "email": "other_p@university.edu",
                    "student_id": "STU-2002",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 400)
        errors = resp.json()["errors"]
        self.assertIn("email", errors)
        self.assertIn("student_id", errors)

    def test_avatar_upload_serve_and_delete(self):
        self._login_student()
        upload_resp = self.client.post(
            reverse("profile-avatar"),
            {"profile_picture": make_test_image()},
        )
        self.assertEqual(upload_resp.status_code, 200)
        avatar_url = upload_resp.json()["user"]["profile_picture_url"]
        self.assertTrue(avatar_url.startswith(f"/api/profile/avatar/{self.student.id}/"))

        # Unauthenticated users cannot fetch avatar
        self.client.logout()
        self.assertEqual(
            self.client.get(reverse("profile-avatar-serve", args=[self.student.id])).status_code,
            401,
        )

        # Authenticated user can fetch avatar
        self._login_student()
        serve_resp = self.client.get(reverse("profile-avatar-serve", args=[self.student.id]))
        self.assertEqual(serve_resp.status_code, 200)
        self.assertEqual(serve_resp["X-Content-Type-Options"], "nosniff")
        avatar_bytes = serve_resp.getvalue()
        self.assertTrue(avatar_bytes.startswith(b"\x89PNG"))

        # Delete avatar
        del_resp = self.client.delete(reverse("profile-avatar"))
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(del_resp.json()["user"]["profile_picture_url"], "")

    def test_avatar_validation_rejects_bad_extension_fake_image_and_large_file(self):
        self._login_student()

        bad_ext = SimpleUploadedFile("note.txt", b"hello", content_type="text/plain")
        resp_ext = self.client.post(reverse("profile-avatar"), {"profile_picture": bad_ext})
        self.assertEqual(resp_ext.status_code, 400)

        fake_png = SimpleUploadedFile("fake.png", b"not actually an image", content_type="image/png")
        resp_fake = self.client.post(reverse("profile-avatar"), {"profile_picture": fake_png})
        self.assertEqual(resp_fake.status_code, 400)

        big_file = SimpleUploadedFile("huge.png", b"0" * (2 * 1024 * 1024 + 10), content_type="image/png")
        resp_big = self.client.post(reverse("profile-avatar"), {"profile_picture": big_file})
        self.assertEqual(resp_big.status_code, 400)

    def test_change_password_validates_and_keeps_session(self):
        self._login_student()

        wrong_curr = self.client.post(
            reverse("profile-change-password"),
            data=json.dumps(
                {
                    "current_password": "wrong-password",
                    "new_password": "BrandNewPassword!456",
                    "new_password_confirm": "BrandNewPassword!456",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(wrong_curr.status_code, 400)
        self.assertIn("current_password", wrong_curr.json()["errors"])

        mismatch = self.client.post(
            reverse("profile-change-password"),
            data=json.dumps(
                {
                    "current_password": "InitialPassword!123",
                    "new_password": "BrandNewPassword!456",
                    "new_password_confirm": "Different!789",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(mismatch.status_code, 400)
        self.assertIn("new_password_confirm", mismatch.json()["errors"])

        ok_resp = self.client.post(
            reverse("profile-change-password"),
            data=json.dumps(
                {
                    "current_password": "InitialPassword!123",
                    "new_password": "BrandNewPassword!456",
                    "new_password_confirm": "BrandNewPassword!456",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(ok_resp.status_code, 200)

        # Session must remain authenticated after password change
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, 200)

        # Verify new password actually works
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password("BrandNewPassword!456"))
