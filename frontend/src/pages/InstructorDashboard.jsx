import { useAuth } from "../contexts/AuthContext";

export default function InstructorDashboard() {
  const { user } = useAuth();

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <span className="badge text-bg-info mb-2">Instructor Dashboard</span>
        <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
        <p className="text-secondary mb-0">
          {user.designation ? `${user.designation}` : "Instructor"}
          {user.department ? ` · ${user.department}` : ""}
        </p>
      </div>

      <div className="row g-3">
        {[
          { label: "Managed Courses", icon: "bi-journal-bookmark", note: "Available in Feature 5" },
          { label: "Active Assignments", icon: "bi-file-earmark-text", note: "Available in Feature 8" },
          { label: "Pending Submissions", icon: "bi-inbox", note: "Available in Feature 9" },
          { label: "Course Analytics", icon: "bi-graph-up", note: "Available in Feature 15" },
        ].map((card) => (
          <div className="col-sm-6 col-xl-3" key={card.label}>
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">{card.label}</span>
                <i className={`bi ${card.icon} text-info`} aria-hidden="true" />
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
