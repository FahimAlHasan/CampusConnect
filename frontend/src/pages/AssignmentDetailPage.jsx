import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toLocalDatetimeInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AssignmentDetailPage() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canManage = user.role === "admin" || user.role === "instructor";
  const refFileInput = useRef(null);

  const [assignment, setAssignment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [refBusy, setRefBusy] = useState(false);

  const loadAssignment = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/assignments/${assignmentId}/`);
      setAssignment(data.assignment);
    } catch (err) {
      setError(err.message || "Could not load assignment.");
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    loadAssignment();
  }, [loadAssignment]);

  const openEditModal = () => {
    setEditForm({
      title: assignment.title,
      description: assignment.description,
      instructions: assignment.instructions,
      deadline: toLocalDatetimeInput(assignment.deadline),
      max_marks: assignment.max_marks,
      allowed_extensions: assignment.allowed_extensions,
      max_file_size_mb: String(assignment.max_file_size_mb),
      allow_late_submission: assignment.allow_late_submission,
    });
    setEditErrors({});
    setEditOpen(true);
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setEditErrors({});
    try {
      const data = await apiRequest(`/api/assignments/${assignmentId}/`, {
        method: "PATCH",
        body: editForm,
      });
      setAssignment(data.assignment);
      setEditOpen(false);
      setFeedback({ type: "success", text: data.message });
    } catch (err) {
      if (err.data?.errors) {
        setEditErrors(err.data.errors);
      } else {
        setFeedback({ type: "danger", text: err.message || "Failed to update assignment." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete assignment "${assignment.title}"?`)) return;
    try {
      await apiRequest(`/api/assignments/${assignmentId}/`, { method: "DELETE" });
      navigate("/assignments", { replace: true });
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to delete assignment." });
    }
  };

  const handleRefUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setRefBusy(true);
    const fd = new FormData();
    fd.append("reference_file", file);
    try {
      const data = await apiRequest(`/api/assignments/${assignmentId}/reference-file/`, {
        method: "POST",
        body: fd,
      });
      setAssignment(data.assignment);
      setFeedback({ type: "success", text: data.message });
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to upload reference file." });
    } finally {
      setRefBusy(false);
      if (refFileInput.current) refFileInput.current.value = "";
    }
  };

  const handleRefRemove = async () => {
    setRefBusy(true);
    try {
      const data = await apiRequest(`/api/assignments/${assignmentId}/reference-file/`, {
        method: "DELETE",
      });
      setAssignment(data.assignment);
      setFeedback({ type: "warning", text: data.message });
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to remove reference file." });
    } finally {
      setRefBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="cc-card p-5 text-center text-secondary">
        <div className="spinner-border spinner-border-sm me-2" role="status" />
        Loading assignment...
      </div>
    );
  }

  if (error || !assignment) {
    return (
      <div className="cc-card p-4">
        <div className="alert alert-danger py-2 small">{error || "Assignment not found."}</div>
        <Link to="/assignments" className="btn btn-outline-primary btn-sm">
          Back to Assignments
        </Link>
      </div>
    );
  }

  const deadlineText = new Date(assignment.deadline).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="container-fluid px-0">
      <div className="mb-3 d-flex flex-wrap gap-3">
        <Link to="/assignments" className="text-decoration-none small">
          <i className="bi bi-arrow-left me-1" aria-hidden="true" />
          Back to Assignments
        </Link>
        <Link to={`/courses/${assignment.course_id}`} className="text-decoration-none small">
          <i className="bi bi-journal-bookmark me-1" aria-hidden="true" />
          {assignment.course_code} Course Page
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
        <div className="d-flex flex-column flex-md-row align-items-md-start justify-content-between gap-3">
          <div>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span className="badge text-bg-primary">{assignment.course_code}</span>
              {assignment.is_past_due ? (
                <span className="badge text-bg-danger">Past Due</span>
              ) : (
                <span className="badge text-bg-success">Open</span>
              )}
              {assignment.allow_late_submission ? (
                <span className="badge text-bg-warning">Late Submissions Allowed</span>
              ) : (
                <span className="badge text-bg-secondary">No Late Submissions</span>
              )}
            </div>
            <h2 className="h3 fw-bold mb-2">{assignment.title}</h2>
            {assignment.description && <p className="text-secondary mb-0">{assignment.description}</p>}
          </div>
          {canManage && (
            <div className="d-flex gap-2 flex-shrink-0">
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={openEditModal}>
                <i className="bi bi-pencil me-1" aria-hidden="true" />
                Edit
              </button>
              <button type="button" className="btn btn-outline-danger btn-sm" onClick={handleDelete}>
                <i className="bi bi-trash me-1" aria-hidden="true" />
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-8">
          <div className="cc-card p-4 h-100">
            <h3 className="h6 fw-semibold mb-2">Instructions</h3>
            <p className="small text-secondary mb-4" style={{ whiteSpace: "pre-wrap" }}>
              {assignment.instructions || "No additional instructions provided."}
            </p>

            <h3 className="h6 fw-semibold mb-2">Reference / Question File</h3>
            {assignment.has_reference_file ? (
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 rounded bg-body-secondary">
                <div className="small">
                  <div className="fw-semibold">{assignment.reference_filename}</div>
                  <div className="text-secondary">{formatFileSize(assignment.reference_file_size)}</div>
                </div>
                <div className="d-flex gap-2">
                  <a href={assignment.reference_download_url} className="btn btn-primary btn-sm">
                    <i className="bi bi-download me-1" aria-hidden="true" />
                    Download
                  </a>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm"
                      disabled={refBusy}
                      onClick={handleRefRemove}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="small text-secondary mb-2">No reference file attached.</div>
            )}

            {canManage && (
              <div className="mt-3">
                <input
                  ref={refFileInput}
                  type="file"
                  className="d-none"
                  onChange={handleRefUpload}
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={refBusy}
                  onClick={() => refFileInput.current?.click()}
                >
                  <i className="bi bi-paperclip me-1" aria-hidden="true" />
                  {refBusy
                    ? "Uploading..."
                    : assignment.has_reference_file
                      ? "Replace Reference File"
                      : "Attach Reference File"}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="cc-card p-4 h-100">
            <h3 className="h6 fw-semibold mb-3">Submission Rules</h3>
            <div className="small d-flex flex-column gap-2">
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Deadline</span>
                <span className="fw-medium text-end">{deadlineText}</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Maximum Marks</span>
                <span className="fw-medium">{assignment.max_marks}</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Allowed Formats</span>
                <span className="fw-medium text-uppercase text-end">
                  {assignment.allowed_extension_list.join(", ")}
                </span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Max Upload Size</span>
                <span className="fw-medium">{assignment.max_file_size_mb} MB</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Late Submissions</span>
                <span className="fw-medium">
                  {assignment.allow_late_submission ? "Allowed" : "Closed after deadline"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="cc-card p-4">
        <h3 className="h6 fw-semibold mb-1">Submissions &amp; Grading</h3>
        <p className="text-secondary small mb-0">
          Student file submission uploads, deadline replacement, and instructor grading will be
          enabled in Features 9 &amp; 10.
        </p>
      </div>

      {/* Edit Modal */}
      {editOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <form className="modal-content" onSubmit={handleEditSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Edit Assignment</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setEditOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-sm-8">
                    <label className="form-label fw-medium">Title</label>
                    <input
                      type="text"
                      className={`form-control ${editErrors.title ? "is-invalid" : ""}`}
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    />
                    {editErrors.title && <div className="invalid-feedback">{editErrors.title}</div>}
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Deadline</label>
                    <input
                      type="datetime-local"
                      className={`form-control ${editErrors.deadline ? "is-invalid" : ""}`}
                      value={editForm.deadline}
                      onChange={(e) => setEditForm({ ...editForm, deadline: e.target.value })}
                    />
                    {editErrors.deadline && (
                      <div className="invalid-feedback">{editErrors.deadline}</div>
                    )}
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Description</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-medium">Instructions</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={editForm.instructions}
                      onChange={(e) => setEditForm({ ...editForm, instructions: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Max Marks</label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      className={`form-control ${editErrors.max_marks ? "is-invalid" : ""}`}
                      value={editForm.max_marks}
                      onChange={(e) => setEditForm({ ...editForm, max_marks: e.target.value })}
                    />
                    {editErrors.max_marks && (
                      <div className="invalid-feedback">{editErrors.max_marks}</div>
                    )}
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Allowed Formats</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.allowed_extensions}
                      onChange={(e) =>
                        setEditForm({ ...editForm, allowed_extensions: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label fw-medium">Max Size (MB)</label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      className="form-control"
                      value={editForm.max_file_size_mb}
                      onChange={(e) =>
                        setEditForm({ ...editForm, max_file_size_mb: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-12">
                    <div className="form-check form-switch">
                      <input
                        id="edit-allow-late"
                        type="checkbox"
                        className="form-check-input"
                        checked={editForm.allow_late_submission}
                        onChange={(e) =>
                          setEditForm({ ...editForm, allow_late_submission: e.target.checked })
                        }
                      />
                      <label htmlFor="edit-allow-late" className="form-check-label">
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
                  onClick={() => setEditOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
