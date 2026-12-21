import { useAuth } from "../contexts/AuthContext";

export default function StudentDashboard() {
  const { user } = useAuth();

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <span className="badge text-bg-primary mb-2">Student Dashboard</span>
        <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
        <p className="text-secondary mb-0">
          {user.department ? `${user.department} · ` : ""}
          {user.student_id ? `ID: ${user.student_id}` : "Student Account"}
        </p>
      </div>

      <div className="row g-3">
        {[
          { label: "Enrolled Courses", icon: "bi-book", note: "Available in Feature 6" },
          { label: "Upcoming Deadlines", icon: "bi-clock", note: "Available in Feature 8" },
          { label: "Recent Grades", icon: "bi-award", note: "Available in Feature 10" },
          { label: "Announcements", icon: "bi-megaphone", note: "Available in Feature 11" },
        ].map((card) => (
          <div className="col-sm-6 col-xl-3" key={card.label}>
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">{card.label}</span>
                <i className={`bi ${card.icon} text-primary`} aria-hidden="true" />
              </div>
              <div className="h5 mb-1">—</div>
              <div className="small text-secondary">{card.note}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
