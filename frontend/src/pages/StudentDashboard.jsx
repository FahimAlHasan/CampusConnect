import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

export default function StudentDashboard() {
  const { user } = useAuth();
  const [enrolledCount, setEnrolledCount] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest("/api/courses/?enrolled_only=true");
        if (active && typeof data.count === "number") {
          setEnrolledCount(data.count);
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
            <span className="badge text-bg-primary mb-2">Student Dashboard</span>
            <h2 className="h4 fw-bold mb-1">Welcome, {user.full_name}</h2>
            <p className="text-secondary mb-0">
              {user.department ? `${user.department} · ` : ""}
              {user.student_id ? `ID: ${user.student_id}` : "Student Account"}
            </p>
          </div>
          <Link to="/courses" className="btn btn-primary btn-sm align-self-start align-self-md-center">
            <i className="bi bi-journal-bookmark me-2" aria-hidden="true" />
            Browse / Join Courses
          </Link>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-sm-6 col-xl-3">
          <Link to="/courses" className="text-decoration-none text-reset">
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="small text-secondary fw-semibold">Enrolled Courses</span>
                <i className="bi bi-book text-primary" aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-1">{enrolledCount !== null ? enrolledCount : "—"}</div>
              <div className="small text-secondary">View or join by code</div>
            </div>
          </Link>
        </div>

        {[
          { label: "Upcoming Deadlines", icon: "bi-clock", note: "Available in Feature 8" },
          { label: "Recent Grades", icon: "bi-award", note: "Available in Feature 10" },
          { label: "Announcements", icon: "bi-megaphone", note: "Available in Feature 11" },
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
