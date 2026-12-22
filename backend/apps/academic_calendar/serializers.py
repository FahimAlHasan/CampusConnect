"""JSON serialization for academic calendar entries."""


def serialize_event(event, can_manage=False):
    return {
        "id": event.id,
        "title": event.title,
        "description": event.description,
        "event_type": event.event_type,
        "starts_at": event.starts_at.isoformat(),
        "ends_at": event.ends_at.isoformat(),
        "course_id": event.course_id,
        "course_code": event.course.code if event.course_id else None,
        "course_title": event.course.title if event.course_id else None,
        "is_university_wide": event.course_id is None,
        "is_assignment_deadline": False,
        "can_manage": can_manage,
    }


def serialize_assignment_deadline(assignment):
    return {
        "id": f"assignment-{assignment.id}",
        "assignment_id": assignment.id,
        "title": f"Assignment deadline: {assignment.title}",
        "description": f"{assignment.course.code} · {assignment.course.title}",
        "event_type": "assignment_deadline",
        "starts_at": assignment.deadline.isoformat(),
        "ends_at": assignment.deadline.isoformat(),
        "course_id": assignment.course_id,
        "course_code": assignment.course.code,
        "course_title": assignment.course.title,
        "is_university_wide": False,
        "is_assignment_deadline": True,
        "can_manage": False,
        "url": f"/assignments/{assignment.id}",
    }
