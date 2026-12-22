import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardMetric, DashboardPanel } from "../components/DashboardWidgets";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const dateLabel = (value) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";

export default function InstructorDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/courses/"),
      apiRequest("/api/assignments/?upcoming_only=true"),
      apiRequest("/api/analytics/"),
      apiRequest("/api/announcements/"),
      apiRequest("/api/calendar/"),
    ])
      .then(([courses, assignments, analytics, announcements, calendar]) => {
        if (active) setData({ courses, assignments, analytics, announcements, calendar });
      })
      .catch((err) => { if (active) setError(err.message || "Dashboard information could not be loaded."); });
    return () => { active = false; };
  }, []);

  const now = Date.now();
  const activity = [
    ...(data?.announcements.announcements || []).map((item) => ({ key: `a-${item.id}`, title: item.title, subtitle: item.is_platform_wide ? "University-wide announcement" : `${item.course_code} announcement`, date: dateLabel(item.published_at), timestamp: new Date(item.published_at).getTime(), url: "/announcements" })),
    ...(data?.calendar.events || []).filter((item) => !item.is_assignment_deadline && new Date(item.starts_at).getTime() <= now && new Date(item.starts_at).getTime() > now - 30 * 24 * 60 * 60 * 1000).map((item) => ({ key: `e-${item.id}`, title: item.title, subtitle: item.course_code || "University-wide calendar event", date: dateLabel(item.starts_at), timestamp: new Date(item.starts_at).getTime(), url: "/calendar" })),
  ].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  const performance = (data?.analytics.courses || []).slice(0, 5).map((course) => ({
    key: course.course_id,
    title: `${course.course_code} · ${course.course_title}`,
    subtitle: `${course.student_count} students · ${course.completion_percentage}% submissions · average ${course.average_percentage == null ? "—" : `${course.average_percentage}%`}`,
    url: "/analytics",
  }));
  const managedCourses = (data?.courses.courses || []).slice(0, 5).map((course) => ({
    key: course.id,
    title: `${course.code} · ${course.title}`,
    subtitle: `${course.semester} ${course.academic_year}`,
    url: `/courses/${course.id}`,
  }));

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div><span className="badge text-bg-info mb-2">Instructor Dashboard</span><h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2><p className="text-secondary mb-0">{user.designation || "Instructor"}{user.department ? ` · ${user.department}` : ""}</p></div>
          <Link to="/courses" className="btn btn-primary btn-sm align-self-start align-self-md-center"><i className="bi bi-journal-bookmark me-2" aria-hidden="true" />Manage Courses</Link>
        </div>
      </div>
      {error && <div className="alert alert-warning" role="status">{error}</div>}
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Managed courses" value={data?.analytics.summary.course_count ?? "—"} detail="Courses assigned to you" icon="bi-journal-bookmark" to="/courses" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Pending submissions" value={data?.analytics.summary.pending_submission_count ?? "—"} detail="Submitted work awaiting grading" icon="bi-inbox" to="/assignments" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Active assignments" value={data?.assignments.count ?? "—"} detail="Upcoming deadlines" icon="bi-file-earmark-text" to="/assignments" /></div>
        <div className="col-sm-6 col-xl-3"><DashboardMetric label="Students" value={data?.analytics.summary.student_count ?? "—"} detail="Across managed courses" icon="bi-people" to="/analytics" /></div>
      </div>
      <div className="row g-3 mb-3">
        <div className="col-lg-6"><DashboardPanel title="Managed courses" icon="bi-book" to="/courses" items={managedCourses} emptyText="You do not manage any courses yet." /></div>
        <div className="col-lg-6"><DashboardPanel title="Recent course activity" icon="bi-activity" to="/announcements" items={activity} emptyText="No recent announcements or calendar events." /></div>
      </div>
      <DashboardPanel title="Performance summaries" icon="bi-graph-up" to="/analytics" items={performance} emptyText="Course performance will appear when managed courses have activity." />
    </div>
  );
}
