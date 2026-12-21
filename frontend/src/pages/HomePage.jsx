import { useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export default function HomePage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const checkHealth = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/health/");
      setHealth(data);
    } catch (err) {
      setHealth(err.data || null);
      setError(err.message || "Unable to reach the backend API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  const dbConnected = health?.database === "connected";

  return (
    <div className="container-fluid px-0">
      <div className="cc-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div>
            <span className="badge text-bg-primary mb-2">Feature 1 · Foundation</span>
            <h2 className="h4 fw-bold mb-1">Welcome to CampusConnect</h2>
            <p className="text-secondary mb-0">
              Your single-server Django &amp; React academic management platform shell is up and
              running with Bootstrap 5 and persistent light/dark theming.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm align-self-start align-self-md-center"
            onClick={checkHealth}
            disabled={loading}
          >
            <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" />
            {loading ? "Checking..." : "Re-check Status"}
          </button>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-md-4">
          <div className="cc-card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-semibold">Frontend Shell</span>
              <span className="badge text-bg-success">Active</span>
            </div>
            <div className="h5 mb-1">React + Vite</div>
            <p className="text-secondary small mb-0">
              Built into Django static files and served from the same origin.
            </p>
          </div>
        </div>

        <div className="col-md-4">
          <div className="cc-card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-semibold">Backend API</span>
              {loading ? (
                <span className="badge text-bg-secondary">Checking</span>
              ) : health ? (
                <span className="badge text-bg-success">Reachable</span>
              ) : (
                <span className="badge text-bg-danger">Offline</span>
              )}
            </div>
            <div className="h5 mb-1">Django JSON Views</div>
            <p className="text-secondary small mb-0">
              Endpoint <code>GET /api/health/</code> verified via Fetch API.
            </p>
          </div>
        </div>

        <div className="col-md-4">
          <div className="cc-card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-secondary small fw-semibold">PostgreSQL</span>
              {loading ? (
                <span className="badge text-bg-secondary">Checking</span>
              ) : dbConnected ? (
                <span className="badge text-bg-success">Connected</span>
              ) : (
                <span className="badge text-bg-warning">Not Configured</span>
              )}
            </div>
            <div className="h5 mb-1">Database Status</div>
            <p className="text-secondary small mb-0">
              {loading
                ? "Checking PostgreSQL connection..."
                : dbConnected
                  ? "Connected to PostgreSQL successfully."
                  : error || "Add local PostgreSQL credentials in .env to connect."}
            </p>
          </div>
        </div>
      </div>

      <div className="cc-card p-4 mt-4">
        <h3 className="h6 fw-semibold mb-2">Next Feature Planned</h3>
        <p className="text-secondary small mb-0">
          Feature 2 will add the custom <code>User</code> model (Student, Instructor with admin
          approval, and Admin roles), initial PostgreSQL migrations, session-based login/logout,
          CSRF bootstrap, and role-based dashboard routing.
        </p>
      </div>
    </div>
  );
}
