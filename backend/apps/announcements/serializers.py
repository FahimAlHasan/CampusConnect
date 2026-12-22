"""JSON serialization for announcements."""


def serialize_announcement(announcement, can_manage=False):
    return {
        "id": announcement.id,
        "title": announcement.title,
        "content": announcement.content,
        "course_id": announcement.course_id,
        "course_code": announcement.course.code if announcement.course_id else None,
        "course_title": announcement.course.title if announcement.course_id else None,
        "is_platform_wide": announcement.is_platform_wide,
        "published_by": (
            announcement.published_by.get_full_name().strip()
            or announcement.published_by.username
            if announcement.published_by
            else "CampusConnect Administrator"
        ),
        "published_at": announcement.published_at.isoformat(),
        "updated_at": announcement.updated_at.isoformat(),
        "can_manage": can_manage,
    }
