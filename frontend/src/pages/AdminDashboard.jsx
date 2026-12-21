import { useAuth } from "../contexts/AuthContext";

export default function AdminDashboard() {
  const { user } = useAuth();

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <span className="badge text-bg-dark mb-2">Administrator Dashboard</span>
        <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
        <p className="text-secondary mb-0">
          Platform-wide oversight for CampusConnect. Full user management and instructor approval UI
          will arrive in Feature 4 (you can also approve pending instructors in{" "}
          <a href="/admin/" className="text-decoration-none">
            Django Admin
          </a>
          ).
        </p>
      </div>

      <div className="row g-3">
        {[
          { label: "Total Users", icon: "bi-people", note: "Available in Feature 4" },
          { label: "Pending Instructors", icon: "bi-person-check", note: "Available in Feature 4" },
          { label: "Active Courses", icon: "bi-building", note: "Available in Feature 5" },
          { label: "Platform Analytics", icon: "bi-bar-chart-line", note: "Available in Feature 15" },
        ].map((card) => (
          <div className="col-sm-6 col-xl-3" key={card.label}>
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">{card.label}</span>
                <i className={`bi ${card.icon} text-secondary`} aria-hidden="true" />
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
