import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getDashboardPath, useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

const INITIAL_FORM = {
  role: "student",
  first_name: "",
  last_name: "",
  username: "",
  email: "",
  phone: "",
  department: "",
  student_id: "",
  semester: "",
  designation: "",
  password: "",
  password_confirm: "",
};

export default function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [pendingMessage, setPendingMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    setPendingMessage("");
    setSubmitting(true);

    try {
      const data = await register(form);
      if (data.pending_approval) {
        setPendingMessage(data.message);
        setForm(INITIAL_FORM);
      } else {
        navigate(getDashboardPath(data.user.role), { replace: true });
      }
    } catch (err) {
      setError(err.message || "Could not complete registration.");
      if (err.data?.errors) {
        setFieldErrors(err.data.errors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isInstructor = form.role === "instructor";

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
        <div className="cc-card p-4 p-md-5 w-100" style={{ maxWidth: "600px" }}>
          <div className="text-center mb-4">
            <div className="cc-brand-badge mx-auto mb-3" style={{ width: 46, height: 46, fontSize: "1.35rem" }}>
              <i className="bi bi-mortarboard-fill" aria-hidden="true" />
            </div>
            <h1 className="h4 fw-bold mb-1">Create your CampusConnect account</h1>
            <p className="text-secondary small mb-0">
              Students get instant access. Instructor accounts require administrator approval.
            </p>
          </div>

          {pendingMessage && (
            <div className="alert alert-success" role="alert">
              <div className="fw-semibold mb-1">
                <i className="bi bi-check-circle-fill me-2" aria-hidden="true" />
                Registration Submitted
              </div>
              <div className="small mb-2">{pendingMessage}</div>
              <Link to="/login" className="btn btn-sm btn-outline-success">
                Go to Sign In
              </Link>
            </div>
          )}

          {error && (
            <div className="alert alert-danger py-2 small" role="alert">
              <i className="bi bi-exclamation-triangle-fill me-2" aria-hidden="true" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-3">
              <label className="form-label fw-medium d-block">Register as</label>
              <div className="btn-group w-100" role="group" aria-label="Account role">
                <input
                  type="radio"
                  className="btn-check"
                  name="role"
                  id="role-student"
                  checked={form.role === "student"}
                  onChange={() => updateField("role", "student")}
                />
                <label className="btn btn-outline-primary" htmlFor="role-student">
                  <i className="bi bi-person me-2" aria-hidden="true" />
                  Student
                </label>

                <input
                  type="radio"
                  className="btn-check"
                  name="role"
                  id="role-instructor"
                  checked={form.role === "instructor"}
                  onChange={() => updateField("role", "instructor")}
                />
                <label className="btn btn-outline-primary" htmlFor="role-instructor">
                  <i className="bi bi-person-badge me-2" aria-hidden="true" />
                  Instructor
                </label>
              </div>
              {isInstructor && (
                <div className="form-text text-warning-emphasis">
                  <i className="bi bi-info-circle me-1" aria-hidden="true" />
                  Your account will remain inactive until an administrator approves it.
                </div>
              )}
              {fieldErrors.role && <div className="text-danger small mt-1">{fieldErrors.role}</div>}
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <label htmlFor="reg-first-name" className="form-label fw-medium">
                  First Name
                </label>
                <input
                  id="reg-first-name"
                  type="text"
                  className={`form-control ${fieldErrors.first_name ? "is-invalid" : ""}`}
                  value={form.first_name}
                  onChange={(e) => updateField("first_name", e.target.value)}
                  required
                />
                {fieldErrors.first_name && <div className="invalid-feedback">{fieldErrors.first_name}</div>}
              </div>

              <div className="col-sm-6">
                <label htmlFor="reg-last-name" className="form-label fw-medium">
                  Last Name
                </label>
                <input
                  id="reg-last-name"
                  type="text"
                  className={`form-control ${fieldErrors.last_name ? "is-invalid" : ""}`}
                  value={form.last_name}
                  onChange={(e) => updateField("last_name", e.target.value)}
                  required
                />
                {fieldErrors.last_name && <div className="invalid-feedback">{fieldErrors.last_name}</div>}
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <label htmlFor="reg-username" className="form-label fw-medium">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  className={`form-control ${fieldErrors.username ? "is-invalid" : ""}`}
                  value={form.username}
                  onChange={(e) => updateField("username", e.target.value)}
                  required
                />
                {fieldErrors.username && <div className="invalid-feedback">{fieldErrors.username}</div>}
              </div>

              <div className="col-sm-6">
                <label htmlFor="reg-email" className="form-label fw-medium">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  className={`form-control ${fieldErrors.email ? "is-invalid" : ""}`}
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  required
                />
                {fieldErrors.email && <div className="invalid-feedback">{fieldErrors.email}</div>}
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <label htmlFor="reg-department" className="form-label fw-medium">
                  Department
                </label>
                <input
                  id="reg-department"
                  type="text"
                  className="form-control"
                  placeholder="e.g. Computer Science"
                  value={form.department}
                  onChange={(e) => updateField("department", e.target.value)}
                />
              </div>

              <div className="col-sm-6">
                <label htmlFor="reg-phone" className="form-label fw-medium">
                  Phone <span className="text-secondary fw-normal">(optional)</span>
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  className="form-control"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                />
              </div>
            </div>

            {isInstructor ? (
              <div className="mb-3">
                <label htmlFor="reg-designation" className="form-label fw-medium">
                  Designation
                </label>
                <input
                  id="reg-designation"
                  type="text"
                  className="form-control"
                  placeholder="e.g. Lecturer, Assistant Professor"
                  value={form.designation}
                  onChange={(e) => updateField("designation", e.target.value)}
                />
              </div>
            ) : (
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label htmlFor="reg-student-id" className="form-label fw-medium">
                    Student ID <span className="text-secondary fw-normal">(optional)</span>
                  </label>
                  <input
                    id="reg-student-id"
                    type="text"
                    className={`form-control ${fieldErrors.student_id ? "is-invalid" : ""}`}
                    placeholder="e.g. STU-2026-001"
                    value={form.student_id}
                    onChange={(e) => updateField("student_id", e.target.value)}
                  />
                  {fieldErrors.student_id && <div className="invalid-feedback">{fieldErrors.student_id}</div>}
                </div>

                <div className="col-sm-6">
                  <label htmlFor="reg-semester" className="form-label fw-medium">
                    Semester <span className="text-secondary fw-normal">(optional)</span>
                  </label>
                  <input
                    id="reg-semester"
                    type="text"
                    className="form-control"
                    placeholder="e.g. 5th"
                    value={form.semester}
                    onChange={(e) => updateField("semester", e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="row g-3 mb-4">
              <div className="col-sm-6">
                <label htmlFor="reg-password" className="form-label fw-medium">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  className={`form-control ${fieldErrors.password ? "is-invalid" : ""}`}
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  required
                  autoComplete="new-password"
                />
                {fieldErrors.password && <div className="invalid-feedback">{fieldErrors.password}</div>}
              </div>

              <div className="col-sm-6">
                <label htmlFor="reg-password-confirm" className="form-label fw-medium">
                  Confirm Password
                </label>
                <input
                  id="reg-password-confirm"
                  type="password"
                  className={`form-control ${fieldErrors.password_confirm ? "is-invalid" : ""}`}
                  value={form.password_confirm}
                  onChange={(e) => updateField("password_confirm", e.target.value)}
                  required
                  autoComplete="new-password"
                />
                {fieldErrors.password_confirm && (
                  <div className="invalid-feedback">{fieldErrors.password_confirm}</div>
                )}
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-100 fw-medium" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Submitting...
                </>
              ) : isInstructor ? (
                "Request Instructor Account"
              ) : (
                "Create Student Account"
              )}
            </button>
          </form>

          <p className="text-center text-secondary small mt-4 mb-0">
            Already have an account?{" "}
            <Link to="/login" className="text-decoration-none fw-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
