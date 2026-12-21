"""URL routes for course management, enrollment, and materials endpoints."""

from django.urls import path

from apps.courses import enrollment_views, material_views, views

urlpatterns = [
    path("", views.courses_view, name="courses-list"),
    path("enroll/", enrollment_views.enroll_by_code_view, name="courses-enroll-code"),
    path("available-students/", enrollment_views.available_students_view, name="courses-available-students"),
    path("instructors/", views.instructors_list_view, name="courses-instructors"),
    path("<int:course_id>/", views.course_detail_view, name="course-detail"),
    path("<int:course_id>/regenerate-code/", enrollment_views.regenerate_enrollment_code_view, name="course-regenerate-code"),
    path("<int:course_id>/students/", enrollment_views.course_students_view, name="course-students"),
    path("<int:course_id>/students/<int:student_id>/", enrollment_views.remove_course_student_view, name="course-student-remove"),
    path("<int:course_id>/materials/", material_views.course_materials_view, name="course-materials"),
    path("<int:course_id>/materials/<int:material_id>/download/", material_views.download_material_view, name="course-material-download"),
    path("<int:course_id>/materials/<int:material_id>/", material_views.delete_material_view, name="course-material-delete"),
]
