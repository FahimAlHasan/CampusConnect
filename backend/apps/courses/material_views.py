"""Course materials upload, listing, protected download, and deletion JSON views."""

import mimetypes
from pathlib import Path

from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_GET, require_http_methods

from apps.accounts.models import User
from apps.core.permissions import api_login_required
from apps.courses.models import Course, CourseMaterial, Enrollment
from apps.courses.serializers import serialize_material
from apps.courses.views import _can_manage_course

ALLOWED_MATERIAL_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".txt",
    ".csv",
    ".zip",
    ".png",
    ".jpg",
    ".jpeg",
}
MAX_MATERIAL_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB


def _can_view_course_materials(user, course: Course) -> bool:
    """Admins, managing instructors, and enrolled students can view/download materials."""
    if _can_manage_course(user, course):
        return True
    if user.role == User.Role.STUDENT:
        return Enrollment.objects.filter(course=course, student=user).exists()
    return False


@require_http_methods(["GET", "POST"])
@api_login_required
def course_materials_view(request, course_id: int):
    """List course materials (GET) or upload a new material (POST: admin/instructor)."""
    course = get_object_or_404(Course, pk=course_id)

    if request.method == "GET":
        if not _can_view_course_materials(request.user, course):
            return JsonResponse(
                {"error": "Enroll in this course to access its materials."},
                status=403,
            )
        materials = (
            CourseMaterial.objects.filter(course=course)
            .select_related("uploaded_by")
            .order_by("-created_at")
        )
        return JsonResponse(
            {
                "materials": [serialize_material(m) for m in materials],
                "count": materials.count(),
            }
        )

    # POST — only admins and the managing instructor can upload materials
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to upload materials to this course."},
            status=403,
        )

    title = str(request.POST.get("title", "")).strip()
    description = str(request.POST.get("description", "")).strip()
    uploaded_file = request.FILES.get("file")

    errors = {}
    if not title:
        errors["title"] = "Material title is required."

    if not uploaded_file:
        errors["file"] = "Please select a file to upload."
    else:
        ext = Path(uploaded_file.name).suffix.lower()
        if ext not in ALLOWED_MATERIAL_EXTENSIONS:
            allowed_list = ", ".join(sorted(e.lstrip(".").upper() for e in ALLOWED_MATERIAL_EXTENSIONS))
            errors["file"] = f"Unsupported file format. Allowed formats: {allowed_list}."
        elif uploaded_file.size > MAX_MATERIAL_SIZE_BYTES:
            errors["file"] = "File is too large. Maximum size is 15 MB."

    if errors:
        return JsonResponse(
            {"error": "Please fix the validation errors.", "errors": errors},
            status=400,
        )

    material = CourseMaterial.objects.create(
        course=course,
        title=title,
        description=description,
        file=uploaded_file,
        original_filename=Path(uploaded_file.name).name[:255],
        file_size=uploaded_file.size,
        uploaded_by=request.user,
    )

    return JsonResponse(
        {
            "message": "Course material uploaded successfully.",
            "material": serialize_material(material),
        },
        status=201,
    )


@require_GET
@api_login_required
def download_material_view(request, course_id: int, material_id: int):
    """Serve a course material file with permission checks and attachment headers."""
    course = get_object_or_404(Course, pk=course_id)
    if not _can_view_course_materials(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to download this material."},
            status=403,
        )

    material = get_object_or_404(CourseMaterial, pk=material_id, course=course)
    try:
        file_handle = material.file.open("rb")
    except FileNotFoundError as exc:
        raise Http404("Material file not found on server.") from exc

    content_type, _ = mimetypes.guess_type(material.original_filename)
    response = FileResponse(
        file_handle,
        as_attachment=True,
        filename=material.original_filename,
        content_type=content_type or "application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_http_methods(["DELETE"])
@api_login_required
def delete_material_view(request, course_id: int, material_id: int):
    """Delete a course material record and its stored file (admin or managing instructor)."""
    course = get_object_or_404(Course, pk=course_id)
    if not _can_manage_course(request.user, course):
        return JsonResponse(
            {"error": "You do not have permission to delete materials from this course."},
            status=403,
        )

    material = get_object_or_404(CourseMaterial, pk=material_id, course=course)
    file_name = material.file.name if material.file else None
    storage = material.file.storage if material.file else None
    title = material.title
    material.delete()
    if storage and file_name:
        storage.delete(file_name)

    return JsonResponse({"message": f"Material '{title}' deleted."})
