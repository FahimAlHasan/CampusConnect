import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../services/api";

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiRequest(`/api/courses/${courseId}/`);
        if (active) setCourse(data.course);
      } catch (err) {
        if (active) setError(err.message || "Could not load course details.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [courseId]);

  if (loading) {
    return (
      <div className="cc-card p-5 text-center text-secondary">
        <div className="spinner-border spinner-border-sm me-2" role="status" />
        Loading course...
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="cc-card p-4">
        <div className="alert alert-danger py-2 small">{error || "Course not found."}</div>
        <Link to="/courses" className="btn btn-outline-primary btn-sm">
          Back to Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="container-fluid px-0">
      <div className="mb-3">
        <Link to="/courses" className="text-decoration-none small">
          <i className="bi bi-arrow-left me-1" aria-hidden="true" />
          Back to Courses
        </Link>
      </div>

      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <span className="badge text-bg-primary">{course.code}</span>
          <span className={`badge ${course.is_active ? "text-bg-success" : "text-bg-secondary"}`}>
            {course.is_active ? "Active" : "Inactive"}
          </span>
          <span className="badge text-bg-light">
            {course.semester} {course.academic_year}
          </span>
        </div>
        <h2 className="h3 fw-bold mb-2">{course.title}</h2>
        <p className="text-secondary mb-0">
          {course.description || "No description provided for this course."}
        </p>
      </div>

      <div className="row g-3">
        <div className="col-md-6">
          <div className="cc-card p-4 h-100">
            <h3 className="h6 fw-semibold mb-3">Course Information</h3>
            <div className="small d-flex flex-column gap-2">
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Instructor</span>
                <span className="fw-medium">
                  {course.instructor ? course.instructor.full_name : "Unassigned"}
                </span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Start Date</span>
                <span className="fw-medium">{course.start_date || "—"}</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">End Date</span>
                <span className="fw-medium">{course.end_date || "—"}</span>
              </div>
              {course.enrollment_code && (
                <div className="d-flex justify-content-between">
                  <span className="text-secondary">Enrollment Code</span>
                  <code className="fw-bold">{course.enrollment_code}</code>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-md-6">
          <div className="cc-card p-4 h-100">
            <h3 className="h6 fw-semibold mb-3">Upcoming Course Sections</h3>
            <ul className="list-unstyled small text-secondary d-flex flex-column gap-2 mb-0">
              <li>
                <i className="bi bi-people me-2" aria-hidden="true" />
                Enrollments &amp; code joining — Feature 6
              </li>
              <li>
                <i className="bi bi-folder me-2" aria-hidden="true" />
                Course materials &amp; downloads — Feature 7
              </li>
              <li>
                <i className="bi bi-file-earmark-text me-2" aria-hidden="true" />
                Assignments &amp; submissions — Features 8 &amp; 9
              </li>
              <li>
                <i className="bi bi-megaphone me-2" aria-hidden="true" />
                Course announcements — Feature 11
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
