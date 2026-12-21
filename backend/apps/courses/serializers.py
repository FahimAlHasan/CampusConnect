"""Serializers for Course records."""


def serialize_instructor_brief(user) -> dict | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.get_full_name().strip() or user.username,
        "email": user.email,
        "department": user.department,
        "designation": user.designation,
    }


def serialize_course(
    course,
    include_enrollment_code: bool = False,
    enrolled_count: int | None = None,
    is_enrolled: bool | None = None,
) -> dict:
    """Serialize a course. Only admins and the managing instructor should receive enrollment_code."""
    data = {
        "id": course.id,
        "title": course.title,
        "code": course.code,
        "description": course.description,
        "instructor": serialize_instructor_brief(course.instructor),
        "instructor_id": course.instructor_id,
        "semester": course.semester,
        "academic_year": course.academic_year,
        "start_date": course.start_date.isoformat() if course.start_date else None,
        "end_date": course.end_date.isoformat() if course.end_date else None,
        "is_active": course.is_active,
        "enrolled_count": (
            enrolled_count if enrolled_count is not None else course.enrollments.count()
        ),
        "created_at": course.created_at.isoformat() if course.created_at else None,
        "updated_at": course.updated_at.isoformat() if course.updated_at else None,
    }
    if include_enrollment_code:
        data["enrollment_code"] = course.enrollment_code
    if is_enrolled is not None:
        data["is_enrolled"] = is_enrolled
    return data


def serialize_enrollment(enrollment) -> dict:
    student = enrollment.student
    return {
        "id": enrollment.id,
        "course_id": enrollment.course_id,
        "student_id": student.id,
        "username": student.username,
        "full_name": student.get_full_name().strip() or student.username,
        "email": student.email,
        "student_code": student.student_id or "",
        "department": student.department,
        "semester": student.semester,
        "method": enrollment.method,
        "method_label": enrollment.get_method_display(),
        "enrolled_at": enrollment.enrolled_at.isoformat() if enrollment.enrolled_at else None,
    }


def serialize_material(material) -> dict:
    uploaded_by = material.uploaded_by
    return {
        "id": material.id,
        "course_id": material.course_id,
        "title": material.title,
        "description": material.description,
        "original_filename": material.original_filename,
        "file_size": material.file_size,
        "download_url": f"/api/courses/{material.course_id}/materials/{material.id}/download/",
        "uploaded_by": (
            uploaded_by.get_full_name().strip() or uploaded_by.username
            if uploaded_by
            else "Unknown"
        ),
        "created_at": material.created_at.isoformat() if material.created_at else None,
    }
