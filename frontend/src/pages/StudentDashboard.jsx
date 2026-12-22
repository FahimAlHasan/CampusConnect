import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardMetric, DashboardPanel } from "../components/DashboardWidgets";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const dateLabel = (value, options = { month: "short", day: "numeric" }) =>
  value ? new Date(value).toLocaleDateString(undefined, options) : "";

export default function StudentDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/courses/?enrolled_only=true"),
      apiRequest("/api/assignments/?upcoming_only=true"),
      apiRequest("/api/announcements/"),
      apiRequest("/api/analytics/"),
      apiRequest("/api/notifications/"),
      apiRequest("/api/calendar/"),
    ])
      .then(([courses, assignments, announcements, analytics, notifications, calendar]) => {
        if (active) setData({ courses, assignments, announcements, analytics, notifications, calendar });
      })
      .catch((err) => { if (active) setError(err.message || "Dashboard information could not be loaded."); });
    return () => { active = false; };
  }, []);

  const now = Date.now();
  const upcomingEvents = (data?.calendar.events || [])
    .filter((event) => new Date(event.starts_at).getTime() >= now)
    .slice(0, 5)
    .map((event) => ({ key: event.id, title: event.title, subtitle: event.course_code || "University-wide", date: dateLabel(event.starts_at, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), url: event.url || "/calendar" }));
  const deadlines = (data?.assignments.assignments || []).slice(0, 5).map((item) => ({
    key: item.id,
    title: item.title,
    subtitle: `${item.course_code} · ${item.course_title}`,
    date: dateLabel(item.deadline),
    url: `/assignments/${item.id}`,
  }));
  const announcementItems = (data?.announcements.announcements || []).slice(0, 4).map((item) => ({
    key: item.id,
    title: item.title,
    subtitle: item.is_platform_wide ? "University-wide" : item.course_code,
    date: dateLabel(item.published_at),
    url: "/announcements",
  }));
  const gradeItems = (data?.analytics.recent_grades || []).slice(0, 5).map((item) => ({
    key: item.assignment_id,
    title: item.assignment_title,
    subtitle: `${item.course_code} · ${item.marks} / ${item.max_marks} (${item.percentage}%)`,
    date: dateLabel(item.graded_at),
    url: `/assignments/${item.assignment_id}`,
  }));
  const notificationItems = (data?.notifications.notifications || []).slice(0, 5).map((item) => ({
    key: item.id,
    title: item.title,
    subtitle: item.message,
    date: dateLabel(item.created_at),
    url: item.url || "/notifications",
  }));
  const courseItems = (data?.courses.courses || []).slice(0, 5).map((item) => ({
    key: item.id,
    title: `${item.code} · ${item.title}`,
    subtitle: `${item.semester} ${item.academic_year}`,
    url: `/courses/${item.id}`,
  }));

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div><span className="badge text-bg-primary mb-2">Student Dashboard</span><h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2><p className="text-secondary mb-0">{user.department ? `${user.department} · ` : ""}{user.student_id ? `ID: ${user.student_id}` : "Student Account"}</p></div>
          <Link to="/courses" className="btn btn-primary btn-sm align-self-start align-self-md-center"><i className="bi bi-journal-bookmark me-2" aria-hidden="true" />Browse / Join Courses</Link>
        </div>
      </div>
      {error && <div className="alert alert-warning" role="status">{error}</div>}
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Enrolled courses" value={data?.courses.count ?? "—"} detail="Your current courses" icon="bi-journal-bookmark" to="/courses" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Upcoming deadlines" value={data?.assignments.count ?? "—"} detail="Assignments still open" icon="bi-clock" to="/assignments" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Average performance" value={data?.analytics.summary.average_percentage == null ? "—" : `${data.analytics.summary.average_percentage}%`} detail="Across graded work" icon="bi-graph-up" to="/analytics" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Unread notifications" value={data?.notifications.unread_count ?? "—"} detail="Recent updates for you" icon="bi-bell" to="/notifications" /></div>
      </div>
      <div className="row g-3 mb-3">
        <div className="col-lg-6"><DashboardPanel title="Upcoming assignment deadlines" icon="bi-clock-history" to="/assignments" items={deadlines} emptyText="No upcoming deadlines." /></div>
        <div className="col-lg-6"><DashboardPanel title="Upcoming calendar events" icon="bi-calendar3" to="/calendar" items={upcomingEvents} emptyText="No upcoming events." /></div>
      </div>
      <div className="row g-3 mb-3">
        <div className="col-lg-6"><DashboardPanel title="Recent grades" icon="bi-award" to="/analytics" items={gradeItems} emptyText="Grades will appear here after work is reviewed." /></div>
        <div className="col-lg-6"><DashboardPanel title="Recent announcements" icon="bi-megaphone" to="/announcements" items={announcementItems} emptyText="No announcements yet." /></div>
      </div>
      <div className="row g-3">
        <div className="col-lg-6"><DashboardPanel title="My courses" icon="bi-book" to="/courses" items={courseItems} emptyText="Join a course to see it here." /></div>
        <div className="col-lg-6"><DashboardPanel title="Notifications" icon="bi-bell" to="/notifications" items={notificationItems} emptyText="You have no notifications." /></div>
      </div>
    </div>
  );
}
