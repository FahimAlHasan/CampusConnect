import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const EMPTY_FORM = { title: "", description: "", event_type: "other", course_id: "", starts_at: "", ends_at: "" };
const EVENT_LABELS = { class: "Class", exam: "Exam", other: "Other", assignment_deadline: "Assignment deadline" };

function localInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function isoValue(value) {
  return value ? new Date(value).toISOString() : "";
}

function monthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export default function CalendarPage() {
  const { user } = useAuth();
  const canCreate = user.role === "admin" || user.role === "instructor";
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [events, setEvents] = useState([]);
  const [courses, setCourses] = useState([]);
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
      const requests = [apiRequest("/api/calendar/")];
      if (canCreate) requests.push(apiRequest("/api/courses/"));
      const [calendarData, courseData] = await Promise.all(requests);
      setEvents(calendarData.events || []);
      if (courseData) setCourses(courseData.courses || []);
    } catch (err) {
      setError(err.message || "Could not load calendar events.");
    } finally {
      setLoading(false);
    }
  }, [canCreate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const monthEvents = useMemo(() => events.filter((event) => {
    const date = new Date(event.starts_at);
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
  }), [events, month]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (event) => {
    setEditing(event);
    setForm({
      title: event.title,
      description: event.description,
      event_type: event.event_type,
      course_id: event.course_id || "",
      starts_at: localInputValue(event.starts_at),
      ends_at: localInputValue(event.ends_at),
    });
    setFormError("");
    setModalOpen(true);
  };

  const saveEvent = async (submitEvent) => {
    submitEvent.preventDefault();
    setSaving(true);
    setFormError("");
    const payload = {
      ...form,
      course_id: form.course_id || null,
      starts_at: isoValue(form.starts_at),
      ends_at: isoValue(form.ends_at),
    };
    try {
      const data = editing
        ? await apiRequest(`/api/calendar/${editing.id}/`, { method: "PATCH", body: payload })
        : await apiRequest("/api/calendar/", { method: "POST", body: payload });
      setModalOpen(false);
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setFormError(err.data?.errors ? Object.values(err.data.errors).join(" ") : err.message || "Could not save event.");
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (event) => {
    if (!window.confirm(`Delete “${event.title}”?`)) return;
    try {
      const data = await apiRequest(`/api/calendar/${event.id}/`, { method: "DELETE" });
      setNotice(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || "Could not delete event.");
    }
  };

  const shiftMonth = (offset) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">Academic Calendar</h2>
          <p className="small text-secondary mb-0">Course events, university dates, and assignment deadlines.</p>
        </div>
        {canCreate && <button type="button" className="btn btn-primary btn-sm align-self-start align-self-md-center" onClick={openCreate}><i className="bi bi-plus-lg me-2" aria-hidden="true" />Add Event</button>}
      </div>

      {notice && <div className="alert alert-success py-2 small" role="status">{notice}<button type="button" className="btn-close float-end" aria-label="Dismiss" onClick={() => setNotice("")} /></div>}
      {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}

      <div className="cc-card p-3 mb-3 d-flex align-items-center justify-content-between gap-3">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month"><i className="bi bi-chevron-left" aria-hidden="true" /></button>
        <h3 className="h5 fw-semibold mb-0 text-center">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month"><i className="bi bi-chevron-right" aria-hidden="true" /></button>
      </div>

      {loading ? (
        <div className="cc-card p-5 text-center text-secondary"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading calendar...</div>
      ) : monthEvents.length === 0 ? (
        <div className="cc-card p-5 text-center"><i className="bi bi-calendar3 fs-1 text-secondary d-block mb-2" aria-hidden="true" /><h3 className="h6 fw-semibold">No events this month</h3><p className="small text-secondary mb-0">Assignment deadlines and relevant academic events will appear here.</p></div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {monthEvents.map((event) => (
            <article className="cc-card p-3" key={event.id}>
              <div className="d-flex flex-column flex-sm-row align-items-sm-center gap-3">
                <div className="rounded bg-body-secondary text-center px-3 py-2 flex-shrink-0">
                  <div className="small text-uppercase text-secondary">{new Date(event.starts_at).toLocaleDateString(undefined, { month: "short" })}</div>
                  <div className="h4 fw-bold mb-0">{new Date(event.starts_at).getDate()}</div>
                </div>
                <div className="flex-grow-1">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <span className={`badge ${event.is_assignment_deadline ? "text-bg-warning" : event.is_university_wide ? "text-bg-primary" : "text-bg-info"}`}>{EVENT_LABELS[event.event_type] || "Event"}</span>
                    {event.is_university_wide ? <span className="small text-secondary">University-wide</span> : event.course_code && <span className="small text-secondary">{event.course_code} · {event.course_title}</span>}
                  </div>
                  <h4 className="h6 fw-semibold mb-1">{event.title}</h4>
                  <div className="small text-secondary">{new Date(event.starts_at).toLocaleString()} {event.ends_at !== event.starts_at && `– ${new Date(event.ends_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}</div>
                  {event.description && <p className="small mt-2 mb-0" style={{ whiteSpace: "pre-wrap" }}>{event.description}</p>}
                  {event.url && <Link to={event.url} className="small text-decoration-none d-inline-block mt-2">Open assignment <i className="bi bi-arrow-right" aria-hidden="true" /></Link>}
                </div>
                {event.can_manage && <div className="d-flex gap-2 align-self-start"><button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => openEdit(event)}>Edit</button><button type="button" className="btn btn-outline-danger btn-sm" onClick={() => deleteEvent(event)}>Delete</button></div>}
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <form className="modal-content" onSubmit={saveEvent}>
              <div className="modal-header"><h3 className="modal-title h5 fw-semibold">{editing ? "Edit Calendar Event" : "Add Calendar Event"}</h3><button type="button" className="btn-close" onClick={() => setModalOpen(false)} aria-label="Close" /></div>
              <div className="modal-body">
                {formError && <div className="alert alert-danger py-2 small" role="alert">{formError}</div>}
                {!editing && <div className="mb-3"><label htmlFor="calendar-course" className="form-label fw-medium">Audience</label><select id="calendar-course" className="form-select" value={form.course_id} onChange={(event) => setForm({ ...form, course_id: event.target.value })} required={user.role === "instructor"}>{user.role === "admin" && <option value="">University-wide event</option>}{user.role === "instructor" && <option value="" disabled>Select a course...</option>}{courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}</select></div>}
                <div className="row g-3">
                  <div className="col-md-8"><label htmlFor="calendar-title" className="form-label fw-medium">Title</label><input id="calendar-title" type="text" maxLength="200" className="form-control" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></div>
                  <div className="col-md-4"><label htmlFor="calendar-type" className="form-label fw-medium">Event type</label><select id="calendar-type" className="form-select" value={form.event_type} onChange={(event) => setForm({ ...form, event_type: event.target.value })}><option value="class">Class</option><option value="exam">Exam</option><option value="other">Other</option></select></div>
                  <div className="col-md-6"><label htmlFor="calendar-start" className="form-label fw-medium">Starts</label><input id="calendar-start" type="datetime-local" className="form-control" value={form.starts_at} onChange={(event) => setForm({ ...form, starts_at: event.target.value })} required /></div>
                  <div className="col-md-6"><label htmlFor="calendar-end" className="form-label fw-medium">Ends</label><input id="calendar-end" type="datetime-local" className="form-control" value={form.ends_at} onChange={(event) => setForm({ ...form, ends_at: event.target.value })} required /></div>
                  <div className="col-12"><label htmlFor="calendar-description" className="form-label fw-medium">Details <span className="text-secondary fw-normal">(optional)</span></label><textarea id="calendar-description" className="form-control" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div>
                </div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving || (user.role === "instructor" && !courses.length)}>{saving ? "Saving..." : editing ? "Save Changes" : "Create Event"}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
