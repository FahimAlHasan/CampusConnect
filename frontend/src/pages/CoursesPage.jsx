import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const EMPTY_FORM = {
  title: "",
  code: "",
  description: "",
  semester: "",
  academic_year: "",
  start_date: "",
  end_date: "",
  instructor_id: "",
  is_active: true,
};

export default function CoursesPage() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const isInstructor = user.role === "instructor";
  const isStudent = user.role === "student";
  const canCreate = isAdmin || isInstructor;

  const [courses, setCourses] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [filters, setFilters] = useState({ q: "", is_active: "", enrolled_only: false });

  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (canCreate && filters.is_active !== "") params.set("is_active", filters.is_active);
      if (isStudent && filters.enrolled_only) params.set("enrolled_only", "true");
      const query = params.toString() ? `?${params.toString()}` : "";
      const data = await apiRequest(`/api/courses/${query}`);
      setCourses(data.courses || []);
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to load courses." });
    } finally {
      setLoading(false);
    }
  }, [filters, canCreate, isStudent]);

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
      await loadCourses();
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Could not join course." });
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    (async () => {
      try {
        const data = await apiRequest("/api/courses/instructors/");
        if (active) setInstructors(data.instructors || []);
      } catch {
        // Ignore dropdown error; admin can still save unassigned
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (course) => {
    setEditingCourse(course);
    setForm({
      title: course.title || "",
      code: course.code || "",
      description: course.description || "",
      semester: course.semester || "",
      academic_year: course.academic_year || "",
      start_date: course.start_date || "",
      end_date: course.end_date || "",
      instructor_id: course.instructor_id ? String(course.instructor_id) : "",
      is_active: course.is_active,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormErrors({});
    const payload = { ...form };
    if (!isAdmin) {
      delete payload.instructor_id;
    }

    try {
      const url = editingCourse ? `/api/courses/${editingCourse.id}/` : "/api/courses/";
      const method = editingCourse ? "PATCH" : "POST";
      const data = await apiRequest(url, { method, body: payload });
      setModalOpen(false);
      setFeedback({ type: "success", text: data.message });
      await loadCourses();
    } catch (err) {
      if (err.data?.errors) {
        setFormErrors(err.data.errors);
      } else {
        setFeedback({ type: "danger", text: err.message || "Could not save course." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const data = await apiRequest(`/api/courses/${deleteTarget.id}/`, { method: "DELETE" });
      setDeleteTarget(null);
      setFeedback({ type: "success", text: data.message });
      await loadCourses();
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Could not delete course." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">
            {isAdmin ? "All Courses" : isInstructor ? "My Courses" : "Course Catalog"}
          </h2>
          <p className="text-secondary small mb-0">
            {isAdmin
              ? "Create courses, oversee schedules, and assign instructors."
              : isInstructor
                ? "Create and manage the courses you teach."
                : "Browse active courses offered this academic year."}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            className="btn btn-primary btn-sm align-self-start align-self-md-center"
            onClick={openCreateModal}
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />
            Create Course
          </button>
        )}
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

      {isStudent && (
        <form className="cc-card p-3 mb-4" onSubmit={handleJoinByCode}>
          <div className="row g-2 align-items-end">
            <div className="col-sm-8 col-md-6 col-lg-4">
              <label htmlFor="join-code-input" className="form-label small fw-medium mb-1">
                Join a Course with Enrollment Code
              </label>
              <input
                id="join-code-input"
                type="text"
                className="form-control form-control-sm text-uppercase"
                placeholder="Enter code (e.g. A1B2C3D4)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                required
              />
            </div>
            <div className="col-sm-4 col-md-3 col-lg-2">
              <button
                type="submit"
                className="btn btn-success btn-sm w-100"
                disabled={joining || !joinCode.trim()}
              >
                <i className="bi bi-box-arrow-in-right me-1" aria-hidden="true" />
                {joining ? "Joining..." : "Enroll"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="cc-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className={canCreate ? "col-md-6" : "col-md-6"}>
            <label htmlFor="course-search" className="form-label small fw-medium mb-1">
              Search Courses
            </label>
            <input
              id="course-search"
              type="search"
              className="form-control form-control-sm"
              placeholder="Title, course code, semester..."
              value={filters.q}
              onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
            />
          </div>
          {canCreate && (
            <div className="col-6 col-md-3">
              <label htmlFor="course-status" className="form-label small fw-medium mb-1">
                Status
              </label>
              <select
                id="course-status"
                className="form-select form-select-sm"
                value={filters.is_active}
                onChange={(e) => setFilters((prev) => ({ ...prev, is_active: e.target.value }))}
              >
                <option value="">All</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          )}
          {isStudent && (
            <div className="col-6 col-md-3">
              <label htmlFor="course-view-filter" className="form-label small fw-medium mb-1">
                Show
              </label>
              <select
                id="course-view-filter"
                className="form-select form-select-sm"
                value={filters.enrolled_only ? "enrolled" : "all"}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    enrolled_only: e.target.value === "enrolled",
                  }))
                }
              >
                <option value="all">All Active Courses</option>
                <option value="enrolled">My Enrolled Courses</option>
              </select>
            </div>
          )}
          <div className="col-6 col-md-3">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm w-100"
              onClick={() => setFilters({ q: "", is_active: "", enrolled_only: false })}
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="cc-card p-5 text-center text-secondary">
          <div className="spinner-border spinner-border-sm me-2" role="status" />
          Loading courses...
        </div>
      ) : courses.length === 0 ? (
        <div className="cc-card p-5 text-center">
          <i className="bi bi-journal-x fs-1 text-secondary d-block mb-2" aria-hidden="true" />
          <h3 className="h6 fw-semibold mb-1">No courses found</h3>
          <p className="text-secondary small mb-3">
            {canCreate
              ? "Create your first course to get started."
              : "No active courses match your search right now."}
          </p>
          {canCreate && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
              Create Course
            </button>
          )}
        </div>
      ) : (
        <div className="row g-3">
          {courses.map((course) => (
            <div className="col-md-6 col-xl-4" key={course.id}>
              <div className="cc-card p-4 h-100 d-flex flex-column">
                <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                  <span className="badge text-bg-primary">{course.code}</span>
                  <div className="d-flex gap-1">
                    {isStudent && course.is_enrolled && (
                      <span className="badge text-bg-success">Enrolled</span>
                    )}
                    {canCreate && (
                      <span className={`badge ${course.is_active ? "text-bg-success" : "text-bg-secondary"}`}>
                        {course.is_active ? "Active" : "Inactive"}
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="h5 fw-semibold mb-1">
                  <Link to={`/courses/${course.id}`} className="text-decoration-none text-reset">
                    {course.title}
                  </Link>
                </h3>
                <p className="text-secondary small mb-3 flex-grow-1">
                  {course.description || "No description provided."}
                </p>

                <div className="small text-secondary d-flex flex-column gap-1 mb-3">
                  <div>
                    <i className="bi bi-person-badge me-2" aria-hidden="true" />
                    {course.instructor ? course.instructor.full_name : "Unassigned"}
                  </div>
                  <div>
                    <i className="bi bi-calendar-event me-2" aria-hidden="true" />
                    {course.semester} {course.academic_year}
                  </div>
                  {canCreate && (
                    <div>
                      <i className="bi bi-people me-2" aria-hidden="true" />
                      {course.enrolled_count} enrolled student{course.enrolled_count === 1 ? "" : "s"}
                    </div>
                  )}
                  {canCreate && course.enrollment_code && (
                    <div>
                      <i className="bi bi-key me-2" aria-hidden="true" />
                      Join Code: <code className="fw-semibold">{course.enrollment_code}</code>
                    </div>
                  )}
                </div>

                <div className="d-flex align-items-center justify-content-between gap-2 pt-2 border-top border-secondary-subtle">
                  <Link to={`/courses/${course.id}`} className="btn btn-outline-primary btn-sm">
                    View Details
                  </Link>
                  {canCreate && (
                    <div className="d-flex gap-1">
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => openEditModal(course)}
                        title="Edit course"
                      >
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        onClick={() => setDeleteTarget(course)}
                        title="Delete course"
                      >
                        <i className="bi bi-trash" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Course Modal */}
      {modalOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <form className="modal-content" onSubmit={handleSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">
                  {editingCourse ? `Edit Course: ${editingCourse.code}` : "Create New Course"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-sm-8">
                    <label className="form-label fw-medium">Course Title</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.title ? "is-invalid" : ""}`}
                      placeholder="e.g. Introduction to Databases"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      required
                    />
                    {formErrors.title && <div className="invalid-feedback">{formErrors.title}</div>}
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Course Code</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.code ? "is-invalid" : ""}`}
                      placeholder="e.g. CSE302"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      required
                    />
                    {formErrors.code && <div className="invalid-feedback">{formErrors.code}</div>}
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Description</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Semester</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.semester ? "is-invalid" : ""}`}
                      placeholder="e.g. Spring"
                      value={form.semester}
                      onChange={(e) => setForm({ ...form, semester: e.target.value })}
                      required
                    />
                    {formErrors.semester && (
                      <div className="invalid-feedback">{formErrors.semester}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Academic Year</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.academic_year ? "is-invalid" : ""}`}
                      placeholder="e.g. 2026"
                      value={form.academic_year}
                      onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                      required
                    />
                    {formErrors.academic_year && (
                      <div className="invalid-feedback">{formErrors.academic_year}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Start Date</label>
                    <input
                      type="date"
                      className={`form-control ${formErrors.start_date ? "is-invalid" : ""}`}
                      value={form.start_date}
                      onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    />
                    {formErrors.start_date && (
                      <div className="invalid-feedback">{formErrors.start_date}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">End Date</label>
                    <input
                      type="date"
                      className={`form-control ${formErrors.end_date ? "is-invalid" : ""}`}
                      value={form.end_date}
                      onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    />
                    {formErrors.end_date && (
                      <div className="invalid-feedback">{formErrors.end_date}</div>
                    )}
                  </div>
                  {isAdmin && (
                    <div className="col-sm-8">
                      <label className="form-label fw-medium">Assigned Instructor</label>
                      <select
                        className={`form-select ${formErrors.instructor_id ? "is-invalid" : ""}`}
                        value={form.instructor_id}
                        onChange={(e) => setForm({ ...form, instructor_id: e.target.value })}
                      >
                        <option value="">Unassigned</option>
                        {instructors.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.full_name} ({inst.email})
                          </option>
                        ))}
                      </select>
                      {formErrors.instructor_id && (
                        <div className="invalid-feedback">{formErrors.instructor_id}</div>
                      )}
                    </div>
                  )}
                  <div className={isAdmin ? "col-sm-4 d-flex align-items-end" : "col-12"}>
                    <div className="form-check form-switch mb-2">
                      <input
                        id="course-is-active"
                        type="checkbox"
                        className="form-check-input"
                        checked={form.is_active}
                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      />
                      <label htmlFor="course-is-active" className="form-check-label">
                        Active course
                      </label>
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : editingCourse ? "Save Changes" : "Create Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Delete Course</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDeleteTarget(null)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                Are you sure you want to delete{" "}
                <strong>
                  {deleteTarget.code} — {deleteTarget.title}
                </strong>
                ? This action cannot be undone.
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                >
                  {deleting ? "Deleting..." : "Delete Course"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
