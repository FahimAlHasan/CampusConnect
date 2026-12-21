import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest("/api/admin/users/");
        if (active && data.summary) {
          setSummary(data.summary);
        }
      } catch {
        // Leave placeholders if request fails
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div>
            <span className="badge text-bg-dark mb-2">Administrator Dashboard</span>
            <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
            <p className="text-secondary mb-0">
              Platform-wide oversight for CampusConnect user accounts, instructor approvals, and
              academic activity.
            </p>
          </div>
          <Link to="/admin-users" className="btn btn-primary btn-sm align-self-start align-self-md-center">
            <i className="bi bi-people me-2" aria-hidden="true" />
            Manage Users
          </Link>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-sm-6 col-xl-3">
          <Link to="/admin-users" className="text-decoration-none text-reset">
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">Total Users</span>
                <i className="bi bi-people text-primary" aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-1">{summary ? summary.total : "—"}</div>
              <div className="small text-secondary">
                {summary ? `${summary.students} students · ${summary.instructors} instructors` : "Loading..."}
              </div>
            </div>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <Link to="/admin-users" className="text-decoration-none text-reset">
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">Pending Instructors</span>
                <i className="bi bi-person-check text-warning" aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-1">{summary ? summary.pending_instructors : "—"}</div>
              <div className="small text-secondary">
                {summary?.pending_instructors > 0 ? "Action required" : "All caught up"}
              </div>
            </div>
          </Link>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="cc-card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="small text-secondary fw-semibold">Active Courses</span>
              <i className="bi bi-building text-secondary" aria-hidden="true" />
            </div>
            <div className="h4 fw-bold mb-1">—</div>
            <div className="small text-secondary">Available in Feature 5</div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="cc-card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="small text-secondary fw-semibold">Platform Analytics</span>
              <i className="bi bi-bar-chart-line text-secondary" aria-hidden="true" />
            </div>
            <div className="h4 fw-bold mb-1">—</div>
            <div className="small text-secondary">Available in Feature 15</div>
          </div>
        </div>
      </div>
    </div>
  );
}
