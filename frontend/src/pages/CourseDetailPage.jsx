import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const { user } = useAuth();
  const isStudent = user.role === "student";
  const canManage = user.role === "admin" || user.role === "instructor";
  const materialFileRef = useRef(null);

  const [course, setCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [materials, setMaterials] = useState([]);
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

  // Upload Material Modal
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [matForm, setMatForm] = useState({ title: "", description: "", file: null });
  const [matErrors, setMatErrors] = useState({});
  const [uploadingMat, setUploadingMat] = useState(false);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/courses/${courseId}/`);
      setCourse(data.course);
      if (canManage) {
        const [sData, mData] = await Promise.all([
          apiRequest(`/api/courses/${courseId}/students/`),
          apiRequest(`/api/courses/${courseId}/materials/`),
        ]);
        setStudents(sData.students || []);
        setMaterials(mData.materials || []);
      } else if (data.course?.is_enrolled) {
        const mData = await apiRequest(`/api/courses/${courseId}/materials/`);
        setMaterials(mData.materials || []);
      } else {
        setMaterials([]);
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

  const handleUploadMaterial = async (event) => {
    event.preventDefault();
    setUploadingMat(true);
    setMatErrors({});

    const formData = new FormData();
    formData.append("title", matForm.title.trim());
    formData.append("description", matForm.description.trim());
    if (matForm.file) {
      formData.append("file", matForm.file);
    }

    try {
      const data = await apiRequest(`/api/courses/${courseId}/materials/`, {
        method: "POST",
        body: formData,
      });
      setMatModalOpen(false);
      setMatForm({ title: "", description: "", file: null });
      if (materialFileRef.current) materialFileRef.current.value = "";
      setFeedback({ type: "success", text: data.message });
      await loadCourse();
    } catch (err) {
      if (err.data?.errors) {
        setMatErrors(err.data.errors);
      } else {
        setFeedback({ type: "danger", text: err.message || "Failed to upload material." });
      }
    } finally {
      setUploadingMat(false);
    }
  };

  const handleDeleteMaterial = async (material) => {
    try {
      const data = await apiRequest(
        `/api/courses/${courseId}/materials/${material.id}/`,
        { method: "DELETE" }
      );
      setFeedback({ type: "warning", text: data.message });
      await loadCourse();
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to delete material." });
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
                <h3 className="h6 fw-semibold mb-3">Quick Links &amp; Upcoming</h3>
                <div className="d-flex flex-column gap-2">
                  <Link
                    to={`/assignments?course_id=${course.id}`}
                    className="btn btn-outline-primary btn-sm align-self-start"
                  >
                    <i className="bi bi-file-earmark-text me-2" aria-hidden="true" />
                    View Course Assignments
                  </Link>
                  <Link to="/announcements" className="btn btn-outline-secondary btn-sm align-self-start mt-2">
                    <i className="bi bi-megaphone me-2" aria-hidden="true" />
                    View announcements
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Course Materials */}
      <div className="cc-card overflow-hidden mb-4">
        <div className="p-3 p-md-4 d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 border-bottom border-secondary-subtle">
          <div>
            <h3 className="h5 fw-semibold mb-0">
              Course Materials {canManage || course.is_enrolled ? `(${materials.length})` : ""}
            </h3>
            <p className="text-secondary small mb-0">
              Lecture notes, slides, and reference files for {course.code}.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              className="btn btn-primary btn-sm align-self-start align-self-sm-center"
              onClick={() => {
                setMatForm({ title: "", description: "", file: null });
                setMatErrors({});
                setMatModalOpen(true);
              }}
            >
              <i className="bi bi-upload me-2" aria-hidden="true" />
              Upload Material
            </button>
          )}
        </div>

        {isStudent && !course.is_enrolled ? (
          <div className="p-4 text-center text-secondary small">
            <i className="bi bi-lock me-2" aria-hidden="true" />
            Enroll in this course to view and download its materials.
          </div>
        ) : materials.length === 0 ? (
          <div className="p-4 text-center text-secondary small">
            No course materials have been uploaded yet.
          </div>
        ) : (
          <div className="list-group list-group-flush">
            {materials.map((mat) => (
              <div
                key={mat.id}
                className="list-group-item d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 py-3"
              >
                <div className="d-flex align-items-start gap-3">
                  <div className="rounded bg-body-secondary p-2 text-primary">
                    <i className="bi bi-file-earmark-arrow-down fs-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="fw-semibold">{mat.title}</div>
                    {mat.description && <div className="small text-secondary">{mat.description}</div>}
                    <div className="small text-secondary mt-1">
                      <span>{mat.original_filename}</span>
                      <span> · {formatFileSize(mat.file_size)}</span>
                      <span> · Uploaded by {mat.uploaded_by}</span>
                    </div>
                  </div>
                </div>
                <div className="d-flex gap-2 flex-shrink-0">
                  <a href={mat.download_url} className="btn btn-outline-primary btn-sm">
                    <i className="bi bi-download me-1" aria-hidden="true" />
                    Download
                  </a>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm"
                      onClick={() => handleDeleteMaterial(mat)}
                      title="Delete material"
                    >
                      <i className="bi bi-trash" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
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

      {/* Upload Material Modal */}
      {matModalOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <form className="modal-content" onSubmit={handleUploadMaterial} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Upload Course Material</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setMatModalOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label fw-medium">Title</label>
                  <input
                    type="text"
                    className={`form-control ${matErrors.title ? "is-invalid" : ""}`}
                    placeholder="e.g. Week 1 — Lecture Slides"
                    value={matForm.title}
                    onChange={(e) => setMatForm({ ...matForm, title: e.target.value })}
                    required
                  />
                  {matErrors.title && <div className="invalid-feedback">{matErrors.title}</div>}
                </div>
                <div className="mb-3">
                  <label className="form-label fw-medium">
                    Description <span className="text-secondary fw-normal">(optional)</span>
                  </label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={matForm.description}
                    onChange={(e) => setMatForm({ ...matForm, description: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label fw-medium">File</label>
                  <input
                    ref={materialFileRef}
                    type="file"
                    className={`form-control ${matErrors.file ? "is-invalid" : ""}`}
                    onChange={(e) => setMatForm({ ...matForm, file: e.target.files?.[0] || null })}
                    required
                  />
                  {matErrors.file && <div className="invalid-feedback">{matErrors.file}</div>}
                  <div className="form-text">
                    PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, CSV, ZIP, PNG, JPG · Max 15 MB
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setMatModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={uploadingMat}>
                  {uploadingMat ? "Uploading..." : "Upload"}
                </button>
              </div>
            </form>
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
