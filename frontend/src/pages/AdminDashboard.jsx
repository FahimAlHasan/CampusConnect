import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardMetric, DashboardPanel } from "../components/DashboardWidgets";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const dateLabel = (value) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/admin/users/"),
      apiRequest("/api/courses/"),
      apiRequest("/api/analytics/"),
      apiRequest("/api/announcements/"),
      apiRequest("/api/calendar/"),
    ])
      .then(([users, courses, analytics, announcements, calendar]) => {
        if (active) setData({ users, courses, analytics, announcements, calendar });
      })
      .catch((err) => { if (active) setError(err.message || "Dashboard information could not be loaded."); });
    return () => { active = false; };
  }, []);

  const platformAnnouncements = (data?.announcements.announcements || [])
    .filter((item) => item.is_platform_wide)
    .slice(0, 5)
    .map((item) => ({ key: item.id, title: item.title, subtitle: "University-wide announcement", date: dateLabel(item.published_at), url: "/announcements" }));
  const courseItems = (data?.courses.courses || []).slice(0, 5).map((course) => ({
    key: course.id,
    title: `${course.code} · ${course.title}`,
    subtitle: course.instructor?.full_name || "Instructor not assigned",
    url: `/courses/${course.id}`,
  }));
  const adminActivity = (data?.calendar.events || [])
    .filter((event) => !event.is_assignment_deadline && new Date(event.starts_at).getTime() >= Date.now())
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
    .slice(0, 5)
    .map((event) => ({ key: event.id, title: event.title, subtitle: event.course_code || "University-wide event", date: dateLabel(event.starts_at), url: "/calendar" }));

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div><span className="badge text-bg-dark mb-2">Administrator Dashboard</span><h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2><p className="text-secondary mb-0">Platform-wide oversight for user accounts, courses, and academic activity.</p></div>
          <Link to="/admin-users" className="btn btn-primary btn-sm align-self-start align-self-md-center"><i className="bi bi-people me-2" aria-hidden="true" />Manage Users</Link>
        </div>
      </div>
      {error && <div className="alert alert-warning" role="status">{error}</div>}
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Total users" value={data?.analytics.summary.users_total ?? "—"} detail={data ? `${data.analytics.summary.students} students · ${data.analytics.summary.instructors} instructors` : "Platform accounts"} icon="bi-people" to="/admin-users" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Pending instructors" value={data?.users.summary.pending_instructors ?? "—"} detail={data?.users.summary.pending_instructors ? "Review applications" : "No approvals waiting"} icon="bi-person-check" to="/admin-users" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Active courses" value={data?.analytics.summary.active_courses ?? "—"} detail={data ? `${data.analytics.summary.courses_total} courses total` : "Platform courses"} icon="bi-journal-bookmark" to="/courses" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Assignments" value={data?.analytics.summary.assignments ?? "—"} detail={data ? `${data.analytics.summary.grading_percentage}% of submissions graded` : "Academic activity"} icon="bi-file-earmark-text" to="/analytics" /></div>
      </div>
      <div className="row g-3">
        <div className="col-lg-6"><DashboardPanel title="Course overview" icon="bi-book" to="/courses" items={courseItems} emptyText="No courses have been created yet." /></div>
        <div className="col-lg-6"><DashboardPanel title="Platform-wide announcements" icon="bi-megaphone" to="/announcements" items={platformAnnouncements} emptyText="No platform-wide announcements." /></div>
        <div className="col-12"><DashboardPanel title="Administrative activity" icon="bi-calendar3" to="/calendar" items={adminActivity} emptyText="No calendar activity is recorded." /></div>
      </div>
    </div>
  );
}
