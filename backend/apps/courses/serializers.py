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


def serialize_course(course, include_enrollment_code: bool = False) -> dict:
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
        "created_at": course.created_at.isoformat() if course.created_at else None,
        "updated_at": course.updated_at.isoformat() if course.updated_at else None,
    }
    if include_enrollment_code:
        data["enrollment_code"] = course.enrollment_code
    return data
