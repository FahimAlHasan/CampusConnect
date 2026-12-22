"""Serializers for Assignment records."""

from django.utils import timezone


def serialize_assignment(assignment) -> dict:
    now = timezone.now()
    is_past_due = assignment.deadline < now
    return {
        "id": assignment.id,
        "course_id": assignment.course_id,
        "course_code": assignment.course.code,
        "course_title": assignment.course.title,
        "title": assignment.title,
        "description": assignment.description,
        "instructions": assignment.instructions,
        "deadline": assignment.deadline.isoformat() if assignment.deadline else None,
        "is_past_due": is_past_due,
        "max_marks": str(assignment.max_marks),
        "allowed_extensions": assignment.allowed_extensions,
        "allowed_extension_list": assignment.allowed_extension_list(),
        "max_file_size_mb": assignment.max_file_size_mb,
        "allow_late_submission": assignment.allow_late_submission,
        "has_reference_file": bool(assignment.reference_file),
        "reference_filename": assignment.reference_filename,
        "reference_file_size": assignment.reference_file_size,
        "reference_download_url": (
            f"/api/assignments/{assignment.id}/reference-file/download/"
            if assignment.reference_file
            else ""
        ),
        "created_at": assignment.created_at.isoformat() if assignment.created_at else None,
        "updated_at": assignment.updated_at.isoformat() if assignment.updated_at else None,
    }


def serialize_submission(submission) -> dict:
    student = submission.student
    return {
        "id": submission.id,
        "assignment_id": submission.assignment_id,
        "student_id": student.id,
        "student_name": student.get_full_name().strip() or student.username,
        "student_username": student.username,
        "original_filename": submission.original_filename,
        "file_size": submission.file_size,
        "is_late": submission.is_late,
        "submitted_at": submission.submitted_at.isoformat(),
        "marks": f"{submission.marks:.2f}" if submission.marks is not None else None,
        "feedback": submission.feedback,
        "feedback_filename": submission.feedback_filename,
        "feedback_file_size": submission.feedback_file_size,
        "feedback_download_url": (
            f"/api/assignments/{submission.assignment_id}/submissions/"
            f"{submission.id}/feedback-download/"
            if submission.feedback_file
            else ""
        ),
        "graded_at": submission.graded_at.isoformat() if submission.graded_at else None,
        "download_url": (
            f"/api/assignments/{submission.assignment_id}/submissions/"
            f"{submission.id}/download/"
        ),
    }
