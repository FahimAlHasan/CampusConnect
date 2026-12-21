import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

const EMPTY_CREATE_FORM = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  role: "student",
  phone: "",
  department: "",
  student_id: "",
  semester: "",
  designation: "",
  password: "",
  is_active: true,
};

function StatusBadge({ user }) {
  if (user.approval_status === "pending") {
    return <span className="badge text-bg-warning">Pending Approval</span>;
  }
  if (user.approval_status === "rejected") {
    return <span className="badge text-bg-danger">Rejected</span>;
  }
  if (!user.is_active) {
    return <span className="badge text-bg-secondary">Inactive</span>;
  }
  return <span className="badge text-bg-success">Active</span>;
}

function RoleBadge({ role }) {
  const cls =
    role === "admin"
      ? "text-bg-dark"
      : role === "instructor"
        ? "text-bg-info"
        : "text-bg-primary";
  return <span className={`badge ${cls} text-capitalize`}>{role}</span>;
}

export default function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    students: 0,
    instructors: 0,
    admins: 0,
    pending_instructors: 0,
    inactive: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [filters, setFilters] = useState({
    q: "",
    role: "",
    approval_status: "",
    is_active: "",
  });

  // Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [createErrors, setCreateErrors] = useState({});
  const [createBusy, setCreateBusy] = useState(false);

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [editBusy, setEditBusy] = useState(false);

  const [resetUser, setResetUser] = useState(null);
  const [resetForm, setResetForm] = useState({ new_password: "", new_password_confirm: "" });
  const [resetErrors, setResetErrors] = useState({});
  const [resetBusy, setResetBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (filters.role) params.set("role", filters.role);
      if (filters.approval_status) params.set("approval_status", filters.approval_status);
      if (filters.is_active !== "") params.set("is_active", filters.is_active);
      const query = params.toString() ? `?${params.toString()}` : "";
      const data = await apiRequest(`/api/admin/users/${query}`);
      setUsers(data.users || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setFeedback({ type: "danger", text: err.message || "Failed to load users." });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const showNotice = (type, text) => {
    setFeedback({ type, text });
  };

  const handleApprove = async (target) => {
    try {
      const data = await apiRequest(`/api/admin/users/${target.id}/approve/`, { method: "POST" });
      showNotice("success", data.message);
      await loadUsers();
    } catch (err) {
      showNotice("danger", err.message || "Failed to approve instructor.");
    }
  };

  const handleReject = async (target) => {
    try {
      const data = await apiRequest(`/api/admin/users/${target.id}/reject/`, { method: "POST" });
      showNotice("warning", data.message);
      await loadUsers();
    } catch (err) {
      showNotice("danger", err.message || "Failed to reject instructor.");
    }
  };

  const handleToggleActive = async (target) => {
    try {
      const data = await apiRequest(`/api/admin/users/${target.id}/`, {
        method: "PATCH",
        body: { is_active: !target.is_active },
      });
      showNotice("success", data.message);
      await loadUsers();
    } catch (err) {
      showNotice("danger", err.message || "Failed to update account status.");
    }
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    setCreateBusy(true);
    setCreateErrors({});
    try {
      const data = await apiRequest("/api/admin/users/", {
        method: "POST",
        body: createForm,
      });
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      showNotice("success", data.message);
      await loadUsers();
    } catch (err) {
      if (err.data?.errors) {
        setCreateErrors(err.data.errors);
      } else {
        showNotice("danger", err.message || "Failed to create user.");
      }
    } finally {
      setCreateBusy(false);
    }
  };

  const openEditModal = (target) => {
    setEditUser(target);
    setEditErrors({});
    setEditForm({
      first_name: target.first_name || "",
      last_name: target.last_name || "",
      email: target.email || "",
      role: target.role,
      phone: target.phone || "",
      department: target.department || "",
      student_id: target.student_id || "",
      semester: target.semester || "",
      designation: target.designation || "",
      is_active: target.is_active,
    });
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    if (!editUser) return;
    setEditBusy(true);
    setEditErrors({});
    try {
      const data = await apiRequest(`/api/admin/users/${editUser.id}/`, {
        method: "PATCH",
        body: editForm,
      });
      setEditUser(null);
      showNotice("success", data.message);
      await loadUsers();
    } catch (err) {
      if (err.data?.errors) {
        setEditErrors(err.data.errors);
      } else {
        showNotice("danger", err.message || "Failed to update user.");
      }
    } finally {
      setEditBusy(false);
    }
  };

  const openResetModal = (target) => {
    setResetUser(target);
    setResetForm({ new_password: "", new_password_confirm: "" });
    setResetErrors({});
  };

  const handleResetSubmit = async (event) => {
    event.preventDefault();
    if (!resetUser) return;
    setResetBusy(true);
    setResetErrors({});
    try {
      const data = await apiRequest(`/api/admin/users/${resetUser.id}/reset-password/`, {
        method: "POST",
        body: resetForm,
      });
      setResetUser(null);
      showNotice("success", data.message);
    } catch (err) {
      if (err.data?.errors) {
        setResetErrors(err.data.errors);
      } else {
        showNotice("danger", err.message || "Failed to reset password.");
      }
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h2 className="h4 fw-bold mb-1">Users &amp; Instructor Approvals</h2>
          <p className="text-secondary small mb-0">
            Manage student, instructor, and administrator accounts across CampusConnect.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm align-self-start align-self-md-center"
          onClick={() => {
            setCreateForm(EMPTY_CREATE_FORM);
            setCreateErrors({});
            setCreateOpen(true);
          }}
        >
          <i className="bi bi-person-plus me-2" aria-hidden="true" />
          Create User
        </button>
      </div>

      {feedback.text && (
        <div className={`alert alert-${feedback.type} alert-dismissible fade show py-2 small`} role="alert">
          {feedback.text}
          <button
            type="button"
            className="btn-close btn-sm"
            aria-label="Close"
            onClick={() => setFeedback({ type: "", text: "" })}
          />
        </div>
      )}

      {/* Summary cards */}
      <div className="row g-3 mb-4">
        {[
          { label: "Total Users", value: summary.total, icon: "bi-people", color: "text-primary" },
          { label: "Students", value: summary.students, icon: "bi-mortarboard", color: "text-success" },
          { label: "Instructors", value: summary.instructors, icon: "bi-person-badge", color: "text-info" },
          {
            label: "Pending Approvals",
            value: summary.pending_instructors,
            icon: "bi-hourglass-split",
            color: summary.pending_instructors > 0 ? "text-warning" : "text-secondary",
          },
        ].map((card) => (
          <div className="col-6 col-lg-3" key={card.label}>
            <div className="cc-card p-3 h-100">
              <div className="d-flex align-items-center justify-content-between mb-1">
                <span className="small text-secondary fw-semibold">{card.label}</span>
                <i className={`bi ${card.icon} ${card.color}`} aria-hidden="true" />
              </div>
              <div className="h4 fw-bold mb-0">{card.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Pending approval quick banner */}
      {summary.pending_instructors > 0 && filters.approval_status !== "pending" && (
        <div className="alert alert-warning d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 py-2 mb-4">
          <div className="small">
            <i className="bi bi-exclamation-circle-fill me-2" aria-hidden="true" />
            <strong>{summary.pending_instructors}</strong> instructor account(s) waiting for approval.
          </div>
          <button
            type="button"
            className="btn btn-warning btn-sm"
            onClick={() =>
              setFilters((prev) => ({
                ...prev,
                role: "instructor",
                approval_status: "pending",
              }))
            }
          >
            Review Pending
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="cc-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-4">
            <label htmlFor="filter-q" className="form-label small fw-medium mb-1">
              Search
            </label>
            <input
              id="filter-q"
              type="search"
              className="form-control form-control-sm"
              placeholder="Name, email, username, ID, department..."
              value={filters.q}
              onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
            />
          </div>
          <div className="col-6 col-md-2">
            <label htmlFor="filter-role" className="form-label small fw-medium mb-1">
              Role
            </label>
            <select
              id="filter-role"
              className="form-select form-select-sm"
              value={filters.role}
              onChange={(e) => setFilters((prev) => ({ ...prev, role: e.target.value }))}
            >
              <option value="">All Roles</option>
              <option value="student">Student</option>
              <option value="instructor">Instructor</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="col-6 col-md-2">
            <label htmlFor="filter-approval" className="form-label small fw-medium mb-1">
              Approval
            </label>
            <select
              id="filter-approval"
              className="form-select form-select-sm"
              value={filters.approval_status}
              onChange={(e) => setFilters((prev) => ({ ...prev, approval_status: e.target.value }))}
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="col-6 col-md-2">
            <label htmlFor="filter-active" className="form-label small fw-medium mb-1">
              Account Status
            </label>
            <select
              id="filter-active"
              className="form-select form-select-sm"
              value={filters.is_active}
              onChange={(e) => setFilters((prev) => ({ ...prev, is_active: e.target.value }))}
            >
              <option value="">All</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
          <div className="col-6 col-md-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm w-100"
              onClick={() => setFilters({ q: "", role: "", approval_status: "", is_active: "" })}
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Users table */}
      <div className="cc-card overflow-hidden">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Department / Info</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-secondary">
                    <div className="spinner-border spinner-border-sm me-2" role="status" />
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-secondary">
                    No users match your current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdmin.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="fw-semibold">
                          {u.full_name} {isSelf && <span className="badge text-bg-light ms-1">You</span>}
                        </div>
                        <div className="small text-secondary">
                          @{u.username} · {u.email}
                        </div>
                      </td>
                      <td>
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="small">
                        <div>{u.department || "—"}</div>
                        {u.role === "student" && u.student_id && (
                          <div className="text-secondary">ID: {u.student_id}</div>
                        )}
                        {u.role === "instructor" && u.designation && (
                          <div className="text-secondary">{u.designation}</div>
                        )}
                      </td>
                      <td>
                        <StatusBadge user={u} />
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap gap-1 justify-content-end">
                          {u.role === "instructor" && u.approval_status === "pending" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => handleApprove(u)}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-danger btn-sm"
                                onClick={() => handleReject(u)}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {u.role === "instructor" && u.approval_status === "rejected" && (
                            <button
                              type="button"
                              className="btn btn-outline-success btn-sm"
                              onClick={() => handleApprove(u)}
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm"
                            onClick={() => openEditModal(u)}
                            title="Edit user"
                          >
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            onClick={() => openResetModal(u)}
                            title="Reset password"
                          >
                            <i className="bi bi-key" aria-hidden="true" />
                          </button>
                          {!isSelf && u.approval_status === "approved" && (
                            <button
                              type="button"
                              className={`btn btn-sm ${
                                u.is_active ? "btn-outline-warning" : "btn-outline-success"
                              }`}
                              onClick={() => handleToggleActive(u)}
                              title={u.is_active ? "Deactivate user" : "Activate user"}
                            >
                              <i
                                className={`bi ${u.is_active ? "bi-person-slash" : "bi-person-check"}`}
                                aria-hidden="true"
                              />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <form className="modal-content" onSubmit={handleCreateSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Create New User</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setCreateOpen(false)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">First Name</label>
                    <input
                      type="text"
                      className={`form-control ${createErrors.first_name ? "is-invalid" : ""}`}
                      value={createForm.first_name}
                      onChange={(e) => setCreateForm({ ...createForm, first_name: e.target.value })}
                      required
                    />
                    {createErrors.first_name && (
                      <div className="invalid-feedback">{createErrors.first_name}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Last Name</label>
                    <input
                      type="text"
                      className={`form-control ${createErrors.last_name ? "is-invalid" : ""}`}
                      value={createForm.last_name}
                      onChange={(e) => setCreateForm({ ...createForm, last_name: e.target.value })}
                      required
                    />
                    {createErrors.last_name && (
                      <div className="invalid-feedback">{createErrors.last_name}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Username</label>
                    <input
                      type="text"
                      className={`form-control ${createErrors.username ? "is-invalid" : ""}`}
                      value={createForm.username}
                      onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                      required
                    />
                    {createErrors.username && (
                      <div className="invalid-feedback">{createErrors.username}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Email</label>
                    <input
                      type="email"
                      className={`form-control ${createErrors.email ? "is-invalid" : ""}`}
                      value={createForm.email}
                      onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                      required
                    />
                    {createErrors.email && (
                      <div className="invalid-feedback">{createErrors.email}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Role</label>
                    <select
                      className="form-select"
                      value={createForm.role}
                      onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    >
                      <option value="student">Student</option>
                      <option value="instructor">Instructor (Approved)</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Temporary Password</label>
                    <input
                      type="password"
                      className={`form-control ${createErrors.password ? "is-invalid" : ""}`}
                      value={createForm.password}
                      onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                      required
                    />
                    {createErrors.password && (
                      <div className="invalid-feedback">{createErrors.password}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Department</label>
                    <input
                      type="text"
                      className="form-control"
                      value={createForm.department}
                      onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Phone</label>
                    <input
                      type="text"
                      className="form-control"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    />
                  </div>
                  {createForm.role === "student" && (
                    <>
                      <div className="col-sm-6">
                        <label className="form-label fw-medium">Student ID</label>
                        <input
                          type="text"
                          className={`form-control ${createErrors.student_id ? "is-invalid" : ""}`}
                          value={createForm.student_id}
                          onChange={(e) =>
                            setCreateForm({ ...createForm, student_id: e.target.value })
                          }
                        />
                        {createErrors.student_id && (
                          <div className="invalid-feedback">{createErrors.student_id}</div>
                        )}
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label fw-medium">Semester</label>
                        <input
                          type="text"
                          className="form-control"
                          value={createForm.semester}
                          onChange={(e) =>
                            setCreateForm({ ...createForm, semester: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}
                  {createForm.role === "instructor" && (
                    <div className="col-sm-6">
                      <label className="form-label fw-medium">Designation</label>
                      <input
                        type="text"
                        className="form-control"
                        value={createForm.designation}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, designation: e.target.value })
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={createBusy}>
                  {createBusy ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <form className="modal-content" onSubmit={handleEditSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Edit User: @{editUser.username}</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setEditUser(null)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">First Name</label>
                    <input
                      type="text"
                      className={`form-control ${editErrors.first_name ? "is-invalid" : ""}`}
                      value={editForm.first_name}
                      onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                    />
                    {editErrors.first_name && (
                      <div className="invalid-feedback">{editErrors.first_name}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Last Name</label>
                    <input
                      type="text"
                      className={`form-control ${editErrors.last_name ? "is-invalid" : ""}`}
                      value={editForm.last_name}
                      onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                    />
                    {editErrors.last_name && (
                      <div className="invalid-feedback">{editErrors.last_name}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Email</label>
                    <input
                      type="email"
                      className={`form-control ${editErrors.email ? "is-invalid" : ""}`}
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                    {editErrors.email && (
                      <div className="invalid-feedback">{editErrors.email}</div>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Role</label>
                    <select
                      className={`form-select ${editErrors.role ? "is-invalid" : ""}`}
                      value={editForm.role}
                      disabled={editUser.id === currentAdmin.id}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    >
                      <option value="student">Student</option>
                      <option value="instructor">Instructor</option>
                      <option value="admin">Administrator</option>
                    </select>
                    {editErrors.role && <div className="invalid-feedback">{editErrors.role}</div>}
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Department</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-medium">Phone</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </div>
                  {editForm.role === "student" && (
                    <>
                      <div className="col-sm-6">
                        <label className="form-label fw-medium">Student ID</label>
                        <input
                          type="text"
                          className={`form-control ${editErrors.student_id ? "is-invalid" : ""}`}
                          value={editForm.student_id}
                          onChange={(e) => setEditForm({ ...editForm, student_id: e.target.value })}
                        />
                        {editErrors.student_id && (
                          <div className="invalid-feedback">{editErrors.student_id}</div>
                        )}
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label fw-medium">Semester</label>
                        <input
                          type="text"
                          className="form-control"
                          value={editForm.semester}
                          onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}
                        />
                      </div>
                    </>
                  )}
                  {editForm.role === "instructor" && (
                    <div className="col-sm-6">
                      <label className="form-label fw-medium">Designation</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editForm.designation}
                        onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                      />
                    </div>
                  )}
                  <div className="col-12">
                    <div className="form-check form-switch">
                      <input
                        id="edit-is-active"
                        type="checkbox"
                        className="form-check-input"
                        checked={editForm.is_active}
                        disabled={editUser.id === currentAdmin.id}
                        onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                      />
                      <label htmlFor="edit-is-active" className="form-check-label">
                        Account is active (can log in)
                      </label>
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setEditUser(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={editBusy}>
                  {editBusy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <form className="modal-content" onSubmit={handleResetSubmit} noValidate>
              <div className="modal-header">
                <h5 className="modal-title fw-semibold">Reset Password: @{resetUser.username}</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setResetUser(null)}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body">
                <p className="small text-secondary">
                  Set a new password for <strong>{resetUser.full_name}</strong>. Follow Django
                  password strength rules.
                </p>
                <div className="mb-3">
                  <label className="form-label fw-medium">New Password</label>
                  <input
                    type="password"
                    className={`form-control ${resetErrors.new_password ? "is-invalid" : ""}`}
                    value={resetForm.new_password}
                    onChange={(e) => setResetForm({ ...resetForm, new_password: e.target.value })}
                    required
                  />
                  {resetErrors.new_password && (
                    <div className="invalid-feedback">{resetErrors.new_password}</div>
                  )}
                </div>
                <div>
                  <label className="form-label fw-medium">Confirm New Password</label>
                  <input
                    type="password"
                    className={`form-control ${resetErrors.new_password_confirm ? "is-invalid" : ""}`}
                    value={resetForm.new_password_confirm}
                    onChange={(e) =>
                      setResetForm({ ...resetForm, new_password_confirm: e.target.value })
                    }
                    required
                  />
                  {resetErrors.new_password_confirm && (
                    <div className="invalid-feedback">{resetErrors.new_password_confirm}</div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setResetUser(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={resetBusy}>
                  {resetBusy ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
