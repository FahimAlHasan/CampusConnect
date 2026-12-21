import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

export default function InstructorDashboard() {
  const { user } = useAuth();
  const [courseCount, setCourseCount] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest("/api/courses/");
        if (active && typeof data.count === "number") {
          setCourseCount(data.count);
        }
      } catch {
        // Leave placeholder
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
            <span className="badge text-bg-info mb-2">Instructor Dashboard</span>
            <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
            <p className="text-secondary mb-0">
              {user.designation ? `${user.designation}` : "Instructor"}
              {user.department ? ` · ${user.department}` : ""}
            </p>
          </div>
          <Link to="/courses" className="btn btn-primary btn-sm align-self-start align-self-md-center">
            <i className="bi bi-journal-bookmark me-2" aria-hidden="true" />
            Manage Courses
          </Link>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-sm-6 col-xl-3">
          <Link to="/courses" className="text-decoration-none text-reset">
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">Managed Courses</span>
                <i className="bi bi-journal-bookmark text-info" aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-1">{courseCount !== null ? courseCount : "—"}</div>
              <div className="small text-secondary">View &amp; create courses</div>
            </div>
          </Link>
        </div>

        {[
          { label: "Active Assignments", icon: "bi-file-earmark-text", note: "Available in Feature 8" },
          { label: "Pending Submissions", icon: "bi-inbox", note: "Available in Feature 9" },
          { label: "Course Analytics", icon: "bi-graph-up", note: "Available in Feature 15" },
        ].map((card) => (
          <div className="col-sm-6 col-xl-3" key={card.label}>
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">{card.label}</span>
                <i className={`bi ${card.icon} text-secondary`} aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-1">—</div>
              <div className="small text-secondary">{card.note}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
