import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../services/api";

const TYPE_ICONS = {
  assignment: "bi-file-earmark-text",
  announcement: "bi-megaphone",
  grade: "bi-award",
  deadline: "bi-clock-history",
};

function notifyLayout() {
  window.dispatchEvent(new Event("campusconnect-notifications-updated"));
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = unreadOnly ? "?unread_only=true" : "";
      const data = await apiRequest(`/api/notifications/${params}`);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      setError(err.message || "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const toggleRead = async (notification) => {
    setBusyId(notification.id);
    setError("");
    try {
      const data = await apiRequest(`/api/notifications/${notification.id}/`, {
        method: "PATCH",
        body: { is_read: !notification.is_read },
      });
      setNotifications((current) => unreadOnly
        ? current.filter((item) => item.id !== notification.id)
        : current.map((item) => item.id === notification.id ? data.notification : item));
      setUnreadCount((count) => Math.max(0, count + (notification.is_read ? 1 : -1)));
      notifyLayout();
    } catch (err) {
      setError(err.message || "Could not update notification.");
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    setError("");
    try {
      await apiRequest("/api/notifications/read-all/", { method: "POST" });
      if (unreadOnly) setNotifications([]);
      else setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
      notifyLayout();
    } catch (err) {
      setError(err.message || "Could not mark notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">Notifications</h2>
          <p className="small text-secondary mb-0">Assignment updates, announcements, grades, and upcoming deadlines.</p>
        </div>
        <div className="d-flex align-items-center gap-3">
          <span className="small text-secondary">{unreadCount} unread</span>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={markAllRead} disabled={!unreadCount || markingAll}>
            {markingAll ? "Updating..." : "Mark all read"}
          </button>
        </div>
      </div>

      <div className="cc-card p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="small text-secondary">Your notifications are private to your account.</div>
        <div className="form-check form-switch mb-0">
          <input id="unread-only" type="checkbox" className="form-check-input" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />
          <label htmlFor="unread-only" className="form-check-label small">Unread only</label>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}
      {loading ? (
        <div className="cc-card p-5 text-center text-secondary"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="cc-card p-5 text-center">
          <i className="bi bi-bell fs-1 text-secondary d-block mb-2" aria-hidden="true" />
          <h3 className="h6 fw-semibold">You’re all caught up</h3>
          <p className="small text-secondary mb-0">New updates relevant to you will appear here.</p>
        </div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {notifications.map((notification) => (
            <article className={`cc-card p-3 ${notification.is_read ? "" : "border-primary"}`} key={notification.id}>
              <div className="d-flex align-items-start gap-3">
                <div className={`rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0 ${notification.is_read ? "bg-body-secondary text-secondary" : "bg-primary-subtle text-primary"}`} style={{ width: 40, height: 40 }} aria-hidden="true">
                  <i className={`bi ${TYPE_ICONS[notification.type] || "bi-bell"}`} />
                </div>
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                    <div>
                      <h3 className={`h6 mb-1 ${notification.is_read ? "fw-medium" : "fw-bold"}`}>{notification.title}</h3>
                      <p className="small text-secondary mb-1">{notification.message}</p>
                      <time className="small text-secondary" dateTime={notification.created_at}>{new Date(notification.created_at).toLocaleString()}</time>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      {notification.url && <Link to={notification.url} className="btn btn-outline-primary btn-sm" onClick={() => { if (!notification.is_read) toggleRead(notification); }}>Open</Link>}
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => toggleRead(notification)} disabled={busyId === notification.id}>
                        {busyId === notification.id ? "Saving..." : notification.is_read ? "Mark unread" : "Mark read"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
