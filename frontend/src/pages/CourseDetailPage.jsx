import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const { user } = useAuth();
  const isStudent = user.role === "student";
  const canManage = user.role === "admin" || user.role === "instructor";

  const [course, setCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [regenBusy, setRegenBusy] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  // Add Student Modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [availableStudents, setAvailableStudents] = useState([]);
  const [enrollingId, setEnrollingId] = useState(null);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/courses/${courseId}/`);
      setCourse(data.course);
      if (canManage) {
        const sData = await apiRequest(`/api/courses/${courseId}/students/`);
        setStudents(sData.students || []);
      }
    } catch (err) {
      setError(err.message || "Could not load course details.");
    } finally {
      setLoading(false);
    }
  }, [courseId, canManage]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const loadAvailableStudents = useCallback(
    async (q = "") => {
      try {
        const params = new URLSearchParams({ course_id: courseId });
        if (q.trim()) params.set("q", q.trim());
        const data = await apiRequest(`/api/courses/available-students/?${params.toString()}`);
        setAvailableStudents(data.students || []);
      } catch {
        setAvailableStudents([]);
      }
    },
    [courseId]
  );

  useEffect(() => {
    if (enrollOpen) {
      loadAvailableStudents(studentQuery);
    }
  }, [enrollOpen, studentQuery, loadAvailableStudents]);

  const handleCopyCode = async () => {
    if (!course?.enrollment_code) return;
    try {
      await navigator.clipboard.writeText(course.enrollment_code);
      setFeedback({ type: "success", text: "Enrollment code copied to clipboard." });
    } catch {
      setFeedback({ type: "warning", text: `Enrollment code: ${course.enrollment_code}` });
    }
  };

  const handleRegenerateCode = async () => {
    setRegenBusy(true);
    try {
      const data = await apiRequest(`/api/courses/${courseId}/regenerate-code/`, {
        method: "POST",
      });
      setCourse((prev) => ({ ...prev, enrollment_code: data.enrollment_code }));
      setFeedback({ type: "success", text: data.message });
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to regenerate code." });
    } finally {
      setRegenBusy(false);
    }
  };

  const handleJoinByCode = async (event) => {
    event.preventDefault();
    if (!joinCode.trim()) return;
    setJoining(true);
    try {
      const data = await apiRequest("/api/courses/enroll/", {
        method: "POST",
        body: { enrollment_code: joinCode.trim() },
      });
      setJoinCode("");
      setFeedback({ type: "success", text: data.message });
      await loadCourse();
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to enroll in course." });
    } finally {
      setJoining(false);
    }
  };

  const handleEnrollStudent = async (studentId) => {
    setEnrollingId(studentId);
    try {
      const data = await apiRequest(`/api/courses/${courseId}/students/`, {
        method: "POST",
        body: { student_id: studentId },
      });
      setFeedback({ type: "success", text: data.message });
      await loadCourse();
      await loadAvailableStudents(studentQuery);
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to enroll student." });
    } finally {
      setEnrollingId(null);
    }
  };

  const handleRemoveStudent = async (student) => {
    try {
      const data = await apiRequest(
        `/api/courses/${courseId}/students/${student.student_id}/`,
        { method: "DELETE" }
      );
      setFeedback({ type: "warning", text: data.message });
      await loadCourse();
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to remove student." });
    }
  };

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

      {feedback.text && (
        <div className={`alert alert-${feedback.type} alert-dismissible fade show py-2 small`} role="alert">
          {feedback.text}
          <button
            type="button"
            className="btn-close btn-sm"
            aria-label="Close"
            onClick={() => setFeedback({ type: "", text: "" })}
          />
        </div>
      )}

      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <span className="badge text-bg-primary">{course.code}</span>
          <span className={`badge ${course.is_active ? "text-bg-success" : "text-bg-secondary"}`}>
            {course.is_active ? "Active" : "Inactive"}
          </span>
          {isStudent && course.is_enrolled && (
            <span className="badge text-bg-success">Enrolled</span>
          )}
          <span className="badge text-bg-light">
            {course.semester} {course.academic_year}
          </span>
        </div>
        <h2 className="h3 fw-bold mb-2">{course.title}</h2>
        <p className="text-secondary mb-0">
          {course.description || "No description provided for this course."}
        </p>
      </div>

      <div className="row g-3 mb-4">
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
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Enrolled Students</span>
                <span className="fw-medium">{course.enrolled_count}</span>
              </div>
              {canManage && course.enrollment_code && (
                <div className="pt-2 mt-2 border-top border-secondary-subtle">
                  <div className="text-secondary mb-2">Enrollment Code</div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <code className="fs-6 fw-bold px-2 py-1 rounded bg-body-secondary">
                      {course.enrollment_code}
                    </code>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={handleCopyCode}
                    >
                      <i className="bi bi-clipboard me-1" aria-hidden="true" />
                      Copy
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={handleRegenerateCode}
                      disabled={regenBusy}
                    >
                      <i className="bi bi-arrow-repeat me-1" aria-hidden="true" />
                      {regenBusy ? "Updating..." : "Regenerate"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-md-6">
          <div className="cc-card p-4 h-100">
            {isStudent && !course.is_enrolled ? (
              <>
                <h3 className="h6 fw-semibold mb-2">Enroll in this Course</h3>
                <p className="small text-secondary mb-3">
                  Enter the enrollment code provided by your instructor to join {course.code}.
                </p>
                <form onSubmit={handleJoinByCode} className="d-flex gap-2">
                  <input
                    type="text"
                    className="form-control form-control-sm text-uppercase"
                    placeholder="Enter join code"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-success btn-sm flex-shrink-0"
                    disabled={joining || !joinCode.trim()}
                  >
                    {joining ? "Joining..." : "Enroll"}
                  </button>
                </form>
              </>
            ) : (
              <>
                <h3 className="h6 fw-semibold mb-3">Upcoming Course Sections</h3>
                <ul className="list-unstyled small text-secondary d-flex flex-column gap-2 mb-0">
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
              </>
            )}
          </div>
        </div>
      </div>

      {/* Instructor/Admin Enrolled Students Management */}
      {canManage && (
        <div className="cc-card overflow-hidden">
          <div className="p-3 p-md-4 d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 border-bottom border-secondary-subtle">
            <div>
              <h3 className="h5 fw-semibold mb-0">Enrolled Students ({students.length})</h3>
              <p className="text-secondary small mb-0">
                Add students manually or share the enrollment code above.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm align-self-start align-self-sm-center"
              onClick={() => {
                setStudentQuery("");
                setEnrollOpen(true);
              }}
            >
              <i className="bi bi-person-plus me-2" aria-hidden="true" />
              Enroll Student
            </button>
          </div>

          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Student</th>
                  <th>Student ID</th>
                  <th>Department</th>
                  <th>Method</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4 text-secondary">
                      No students are enrolled in this course yet.
                    </td>
                  </tr>
                ) : (
                  students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="fw-semibold">{s.full_name}</div>
                        <div className="small text-secondary">{s.email}</div>
                      </td>
                      <td className="small">{s.student_code || "—"}</td>
                      <td className="small">{s.department || "—"}</td>
                      <td>
                        <span className="badge text-bg-light">{s.method_label}</span>
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          onClick={() => handleRemoveStudent(s)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Enroll Student Modal */}
      {enrollOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Enroll Student in {course.code}</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setEnrollOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <input
                  type="search"
                  className="form-control mb-3"
                  placeholder="Search active students by name, email, username, or ID..."
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                />

                <div className="list-group" style={{ maxHeight: "320px", overflowY: "auto" }}>
                  {availableStudents.length === 0 ? (
                    <div className="text-center text-secondary small py-4">
                      No unenrolled students match your search.
                    </div>
                  ) : (
                    availableStudents.map((s) => (
                      <div
                        key={s.id}
                        className="list-group-item d-flex align-items-center justify-content-between gap-2"
                      >
                        <div>
                          <div className="fw-semibold small">{s.full_name}</div>
                          <div className="text-secondary small">
                            {s.email}
                            {s.student_code ? ` · ${s.student_code}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm flex-shrink-0"
                          disabled={enrollingId === s.id}
                          onClick={() => handleEnrollStudent(s.id)}
                        >
                          {enrollingId === s.id ? "Adding..." : "Enroll"}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setEnrollOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
