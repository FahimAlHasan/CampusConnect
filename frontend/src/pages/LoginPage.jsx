import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getDashboardPath, useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await login(identifier.trim(), password);
      navigate(getDashboardPath(data.user.role), { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex flex-column">
      <div className="d-flex justify-content-end p-3">
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
          onClick={toggleTheme}
        >
          <i className={`bi ${theme === "dark" ? "bi-sun-fill" : "bi-moon-stars-fill"}`} aria-hidden="true" />
          <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
        </button>
      </div>

      <div className="flex-grow-1 d-flex align-items-center justify-content-center p-3">
        <div className="cc-card p-4 p-md-5 w-100" style={{ maxWidth: "440px" }}>
          <div className="text-center mb-4">
            <div className="cc-brand-badge mx-auto mb-3" style={{ width: 46, height: 46, fontSize: "1.35rem" }}>
              <i className="bi bi-mortarboard-fill" aria-hidden="true" />
            </div>
            <h1 className="h4 fw-bold mb-1">Sign in to CampusConnect</h1>
            <p className="text-secondary small mb-0">
              Access your courses, assignments, grades, and academic schedule.
            </p>
          </div>

          {error && (
            <div className="alert alert-danger py-2 small" role="alert">
              <i className="bi bi-exclamation-triangle-fill me-2" aria-hidden="true" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="login-identifier" className="form-label fw-medium">
                Email or Username
              </label>
              <input
                id="login-identifier"
                type="text"
                className="form-control"
                placeholder="you@university.edu"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoComplete="username"
              />
            </div>

            <div className="mb-4">
              <label htmlFor="login-password" className="form-label fw-medium">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                className="form-control"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button type="submit" className="btn btn-primary w-100 fw-medium" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="text-center text-secondary small mt-4 mb-0">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="text-decoration-none fw-medium">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
