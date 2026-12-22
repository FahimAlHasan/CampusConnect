import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const EMPTY_FORM = { title: "", content: "", course_id: "" };

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const canPublish = user.role === "admin" || user.role === "instructor";
  const [announcements, setAnnouncements] = useState([]);
  const [courses, setCourses] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      const requests = [apiRequest(`/api/announcements/?${params.toString()}`)];
      if (canPublish) requests.push(apiRequest("/api/courses/"));
      const [announcementData, courseData] = await Promise.all(requests);
      setAnnouncements(announcementData.announcements || []);
      if (courseData) setCourses(courseData.courses || []);
    } catch (err) {
      setError(err.message || "Could not load announcements.");
    } finally {
      setLoading(false);
    }
  }, [canPublish, query]);

  useEffect(() => {
    const timer = window.setTimeout(loadData, 200);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (announcement) => {
    setEditing(announcement);
    setForm({ title: announcement.title, content: announcement.content, course_id: announcement.course_id || "" });
    setFormError("");
    setModalOpen(true);
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        await apiRequest(`/api/announcements/${editing.id}/`, {
          method: "PATCH",
          body: { title: form.title, content: form.content },
        });
      } else {
        await apiRequest("/api/announcements/", {
          method: "POST",
          body: { ...form, course_id: form.course_id || null },
        });
      }
      setModalOpen(false);
      setNotice(editing ? "Announcement updated." : "Announcement published.");
      await loadData();
    } catch (err) {
      setFormError(err.message || "Could not save announcement.");
    } finally {
      setSaving(false);
    }
  };

  const deleteAnnouncement = async (announcement) => {
    if (!window.confirm(`Delete “${announcement.title}”?`)) return;
    try {
      const data = await apiRequest(`/api/announcements/${announcement.id}/`, { method: "DELETE" });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not delete announcement.");
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">Announcements</h2>
          <p className="text-secondary small mb-0">
            {canPublish ? "Share updates with your courses or the whole platform." : "Updates for your courses and the CampusConnect community."}
          </p>
        </div>
        {canPublish && (
          <button type="button" className="btn btn-primary btn-sm align-self-start align-self-md-center" onClick={openCreate}>
            <i className="bi bi-plus-lg me-2" aria-hidden="true" />Publish Announcement
          </button>
        )}
      </div>

      {notice && <div className="alert alert-success py-2 small" role="status">{notice}<button type="button" className="btn-close float-end" aria-label="Dismiss" onClick={() => setNotice("")} /></div>}
      {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}

      <div className="cc-card p-3 mb-3">
        <label htmlFor="announcement-search" className="form-label small fw-medium mb-1">Search announcements</label>
        <input id="announcement-search" type="search" className="form-control form-control-sm" placeholder="Search by title or content" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>

      {loading ? (
        <div className="cc-card p-5 text-center text-secondary"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading announcements...</div>
      ) : announcements.length === 0 ? (
        <div className="cc-card p-5 text-center">
          <i className="bi bi-megaphone fs-1 text-secondary d-block mb-2" aria-hidden="true" />
          <h3 className="h6 fw-semibold">No announcements found</h3>
          <p className="small text-secondary mb-0">Relevant course or platform announcements will appear here.</p>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {announcements.map((announcement) => (
            <article className="cc-card p-4" key={announcement.id}>
              <div className="d-flex flex-column flex-sm-row justify-content-between gap-3">
                <div className="flex-grow-1">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                    <span className={`badge ${announcement.is_platform_wide ? "text-bg-primary" : "text-bg-info"}`}>
                      {announcement.is_platform_wide ? "Platform-wide" : announcement.course_code}
                    </span>
                    <span className="small text-secondary">{new Date(announcement.published_at).toLocaleString()}</span>
                  </div>
                  <h3 className="h5 fw-semibold mb-2">{announcement.title}</h3>
                  <p className="small mb-2" style={{ whiteSpace: "pre-wrap" }}>{announcement.content}</p>
                  <div className="small text-secondary">Published by {announcement.published_by}{announcement.course_title ? ` · ${announcement.course_title}` : ""}</div>
                </div>
                {announcement.can_manage && (
                  <div className="d-flex gap-2 align-self-start flex-shrink-0">
                    <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => openEdit(announcement)}>Edit</button>
                    <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => deleteAnnouncement(announcement)}>Delete</button>
                  </div>
                )}
              </div>
              {announcement.course_id && <Link to={`/courses/${announcement.course_id}`} className="small text-decoration-none d-inline-block mt-3">Open course <i className="bi bi-arrow-right" aria-hidden="true" /></Link>}
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <form className="modal-content" onSubmit={submitForm}>
              <div className="modal-header">
                <h3 className="modal-title h5 fw-semibold">{editing ? "Edit Announcement" : "Publish Announcement"}</h3>
                <button type="button" className="btn-close" onClick={() => setModalOpen(false)} aria-label="Close" />
              </div>
              <div className="modal-body">
                {formError && <div className="alert alert-danger py-2 small" role="alert">{formError}</div>}
                {!editing && (
                  <div className="mb-3">
                    <label htmlFor="announcement-course" className="form-label fw-medium">Audience</label>
                    <select id="announcement-course" className="form-select" value={form.course_id} onChange={(event) => setForm({ ...form, course_id: event.target.value })} required={user.role === "instructor"}>
                      {user.role === "admin" && <option value="">All platform users</option>}
                      {user.role === "instructor" && <option value="" disabled>Select a course...</option>}
                      {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
                    </select>
                    {user.role === "instructor" && <div className="form-text">Students enrolled in the selected course can see this announcement.</div>}
                  </div>
                )}
                <div className="mb-3">
                  <label htmlFor="announcement-title" className="form-label fw-medium">Title</label>
                  <input id="announcement-title" type="text" maxLength="200" className="form-control" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
                </div>
                <div>
                  <label htmlFor="announcement-content" className="form-label fw-medium">Announcement</label>
                  <textarea id="announcement-content" className="form-control" rows="6" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving || (user.role === "instructor" && !courses.length)}>{saving ? "Saving..." : editing ? "Save Changes" : "Publish"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
