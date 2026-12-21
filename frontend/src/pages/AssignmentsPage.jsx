import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const EMPTY_FORM = {
  course_id: "",
  title: "",
  description: "",
  instructions: "",
  deadline: "",
  max_marks: "100",
  allowed_extensions: "pdf,doc,docx,txt,zip",
  max_file_size_mb: "10",
  allow_late_submission: false,
  reference_file: null,
};

function formatDeadline(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AssignmentsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const canCreate = user.role === "admin" || user.role === "instructor";
  const fileInputRef = useRef(null);

  const [assignments, setAssignments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [filters, setFilters] = useState({
    q: "",
    course_id: searchParams.get("course_id") || "",
    upcoming_only: false,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadCourses = useCallback(async () => {
    try {
      const url = user.role === "student" ? "/api/courses/?enrolled_only=true" : "/api/courses/";
      const data = await apiRequest(url);
      setCourses(data.courses || []);
    } catch {
      setCourses([]);
    }
  }, [user.role]);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (filters.course_id) params.set("course_id", filters.course_id);
      if (filters.upcoming_only) params.set("upcoming_only", "true");
      const query = params.toString() ? `?${params.toString()}` : "";
      const data = await apiRequest(`/api/assignments/${query}`);
      setAssignments(data.assignments || []);
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to load assignments." });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      course_id: filters.course_id || (courses[0] ? String(courses[0].id) : ""),
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormErrors({});

    const fd = new FormData();
    fd.append("course_id", form.course_id);
    fd.append("title", form.title.trim());
    fd.append("description", form.description.trim());
    fd.append("instructions", form.instructions.trim());
    fd.append("deadline", form.deadline);
    fd.append("max_marks", form.max_marks);
    fd.append("allowed_extensions", form.allowed_extensions);
    fd.append("max_file_size_mb", form.max_file_size_mb);
    fd.append("allow_late_submission", String(form.allow_late_submission));
    if (form.reference_file) {
      fd.append("reference_file", form.reference_file);
    }

    try {
      const data = await apiRequest("/api/assignments/", {
        method: "POST",
        body: fd,
      });
      setModalOpen(false);
      setForm(EMPTY_FORM);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFeedback({ type: "success", text: data.message });
      await loadAssignments();
    } catch (err) {
      if (err.data?.errors) {
        setFormErrors(err.data.errors);
      } else {
        setFeedback({ type: "danger", text: err.message || "Failed to create assignment." });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">Assignments</h2>
          <p className="text-secondary small mb-0">
            {canCreate
              ? "Create assignments, upload reference files, and configure submission rules."
              : "View assignments and deadlines for your enrolled courses."}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            className="btn btn-primary btn-sm align-self-start align-self-md-center"
            onClick={openCreateModal}
            disabled={courses.length === 0}
          >
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />
            Create Assignment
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

      {/* Filter toolbar */}
      <div className="cc-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-5">
            <label htmlFor="assign-search" className="form-label small fw-medium mb-1">
              Search
            </label>
            <input
              id="assign-search"
              type="search"
              className="form-control form-control-sm"
              placeholder="Assignment title, course code..."
              value={filters.q}
              onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
            />
          </div>
          <div className="col-6 col-md-3">
            <label htmlFor="assign-course" className="form-label small fw-medium mb-1">
              Course
            </label>
            <select
              id="assign-course"
              className="form-select form-select-sm"
              value={filters.course_id}
              onChange={(e) => setFilters((prev) => ({ ...prev, course_id: e.target.value }))}
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <div className="form-check form-switch mb-1">
              <input
                id="assign-upcoming"
                type="checkbox"
                className="form-check-input"
                checked={filters.upcoming_only}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, upcoming_only: e.target.checked }))
                }
              />
              <label htmlFor="assign-upcoming" className="form-check-label small">
                Upcoming only
              </label>
            </div>
          </div>
          <div className="col-md-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm w-100"
              onClick={() => setFilters({ q: "", course_id: "", upcoming_only: false })}
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="cc-card p-5 text-center text-secondary">
          <div className="spinner-border spinner-border-sm me-2" role="status" />
          Loading assignments...
        </div>
      ) : assignments.length === 0 ? (
        <div className="cc-card p-5 text-center">
          <i className="bi bi-file-earmark-text fs-1 text-secondary d-block mb-2" aria-hidden="true" />
          <h3 className="h6 fw-semibold mb-1">No assignments found</h3>
          <p className="text-secondary small mb-0">
            {canCreate
              ? courses.length === 0
                ? "Create a course first before adding assignments."
                : "Click Create Assignment to add one."
              : "Assignments for your enrolled courses will appear here."}
          </p>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {assignments.map((a) => (
            <div className="cc-card p-4" key={a.id}>
              <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
                <div>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                    <span className="badge text-bg-primary">{a.course_code}</span>
                    {a.is_past_due ? (
                      <span className="badge text-bg-danger">Past Due</span>
                    ) : (
                      <span className="badge text-bg-success">Open</span>
                    )}
                    {a.allow_late_submission && (
                      <span className="badge text-bg-warning">Late Allowed</span>
                    )}
                    {a.has_reference_file && (
                      <span className="badge text-bg-secondary">
                        <i className="bi bi-paperclip me-1" aria-hidden="true" />
                        Attachment
                      </span>
                    )}
                  </div>
                  <h3 className="h5 fw-semibold mb-1">
                    <Link to={`/assignments/${a.id}`} className="text-decoration-none text-reset">
                      {a.title}
                    </Link>
                  </h3>
                  <div className="small text-secondary d-flex flex-wrap gap-3">
                    <span>
                      <i className="bi bi-calendar-event me-1" aria-hidden="true" />
                      Due: {formatDeadline(a.deadline)}
                    </span>
                    <span>
                      <i className="bi bi-award me-1" aria-hidden="true" />
                      Max Marks: {a.max_marks}
                    </span>
                    <span>
                      <i className="bi bi-file-earmark me-1" aria-hidden="true" />
                      {a.allowed_extension_list.map((e) => e.toUpperCase()).join(", ")} · Max{" "}
                      {a.max_file_size_mb} MB
                    </span>
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <Link to={`/assignments/${a.id}`} className="btn btn-outline-primary btn-sm">
                    View Assignment
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Assignment Modal */}
      {modalOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleCreateSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Create Assignment</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Course</label>
                    <select
                      className={`form-select ${formErrors.course_id ? "is-invalid" : ""}`}
                      value={form.course_id}
                      onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                      required
                    >
                      <option value="">Select course...</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.title}
                        </option>
                      ))}
                    </select>
                    {formErrors.course_id && (
                      <div className="invalid-feedback">{formErrors.course_id}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Deadline</label>
                    <input
                      type="datetime-local"
                      className={`form-control ${formErrors.deadline ? "is-invalid" : ""}`}
                      value={form.deadline}
                      onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                      required
                    />
                    {formErrors.deadline && (
                      <div className="invalid-feedback">{formErrors.deadline}</div>
                    )}
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Assignment Title</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.title ? "is-invalid" : ""}`}
                      placeholder="e.g. Lab 2 — SQL Normalization"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      required
                    />
                    {formErrors.title && <div className="invalid-feedback">{formErrors.title}</div>}
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Description</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Instructions</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={form.instructions}
                      onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Maximum Marks</label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      className={`form-control ${formErrors.max_marks ? "is-invalid" : ""}`}
                      value={form.max_marks}
                      onChange={(e) => setForm({ ...form, max_marks: e.target.value })}
                    />
                    {formErrors.max_marks && (
                      <div className="invalid-feedback">{formErrors.max_marks}</div>
                    )}
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Allowed Formats</label>
                    <input
                      type="text"
                      className={`form-control ${formErrors.allowed_extensions ? "is-invalid" : ""}`}
                      placeholder="pdf,doc,docx,zip"
                      value={form.allowed_extensions}
                      onChange={(e) => setForm({ ...form, allowed_extensions: e.target.value })}
                    />
                    {formErrors.allowed_extensions && (
                      <div className="invalid-feedback">{formErrors.allowed_extensions}</div>
                    )}
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Max File Size (MB)</label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      className={`form-control ${formErrors.max_file_size_mb ? "is-invalid" : ""}`}
                      value={form.max_file_size_mb}
                      onChange={(e) => setForm({ ...form, max_file_size_mb: e.target.value })}
                    />
                    {formErrors.max_file_size_mb && (
                      <div className="invalid-feedback">{formErrors.max_file_size_mb}</div>
                    )}
                  </div>
                  <div className="col-sm-8">
                    <label className="form-label fw-medium">
                      Reference File <span className="text-secondary fw-normal">(optional)</span>
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className={`form-control ${formErrors.reference_file ? "is-invalid" : ""}`}
                      onChange={(e) =>
                        setForm({ ...form, reference_file: e.target.files?.[0] || null })
                      }
                    />
                    {formErrors.reference_file && (
                      <div className="invalid-feedback">{formErrors.reference_file}</div>
                    )}
                  </div>
                  <div className="col-sm-4 d-flex align-items-end">
                    <div className="form-check form-switch mb-2">
                      <input
                        id="assign-allow-late"
                        type="checkbox"
                        className="form-check-input"
                        checked={form.allow_late_submission}
                        onChange={(e) =>
                          setForm({ ...form, allow_late_submission: e.target.checked })
                        }
                      />
                      <label htmlFor="assign-allow-late" className="form-check-label">
                        Allow late submissions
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
                  {saving ? "Creating..." : "Create Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
