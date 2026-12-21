import { useEffect, useRef, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "../services/api";

function getInitials(user) {
  const parts = (user.full_name || user.username || "U").trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    email: user.email || "",
    phone: user.phone || "",
    department: user.department || "",
    student_id: user.student_id || "",
    semester: user.semester || "",
    designation: user.designation || "",
  });

  const [profileErrors, setProfileErrors] = useState({});
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarError, setAvatarError] = useState("");

  const [pwdForm, setPwdForm] = useState({
    current_password: "",
    new_password: "",
    new_password_confirm: "",
  });
  const [pwdErrors, setPwdErrors] = useState({});
  const [pwdMessage, setPwdMessage] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    setForm({
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      email: user.email || "",
      phone: user.phone || "",
      department: user.department || "",
      student_id: user.student_id || "",
      semester: user.semester || "",
      designation: user.designation || "",
    });
  }, [user]);

  const handleFieldChange = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setProfileErrors((prev) => ({ ...prev, [name]: undefined }));
    setProfileMessage("");
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileError("");
    setProfileMessage("");
    setProfileErrors({});

    try {
      const data = await apiRequest("/api/profile/", {
        method: "PATCH",
        body: form,
      });
      updateUser(data.user);
      setProfileMessage(data.message || "Profile updated.");
    } catch (err) {
      setProfileError(err.message || "Failed to update profile.");
      if (err.data?.errors) {
        setProfileErrors(err.data.errors);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelected = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setAvatarBusy(true);
    setAvatarError("");
    setAvatarMessage("");

    const formData = new FormData();
    formData.append("profile_picture", file);

    try {
      const data = await apiRequest("/api/profile/avatar/", {
        method: "POST",
        body: formData,
      });
      updateUser(data.user);
      setAvatarMessage(data.message || "Profile picture updated.");
    } catch (err) {
      setAvatarError(err.message || "Failed to upload image.");
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError("");
    setAvatarMessage("");
    try {
      const data = await apiRequest("/api/profile/avatar/", { method: "DELETE" });
      updateUser(data.user);
      setAvatarMessage(data.message || "Profile picture removed.");
    } catch (err) {
      setAvatarError(err.message || "Failed to remove image.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handlePwdFieldChange = (name, value) => {
    setPwdForm((prev) => ({ ...prev, [name]: value }));
    setPwdErrors((prev) => ({ ...prev, [name]: undefined }));
    setPwdMessage("");
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setSavingPwd(true);
    setPwdError("");
    setPwdMessage("");
    setPwdErrors({});

    try {
      const data = await apiRequest("/api/profile/change-password/", {
        method: "POST",
        body: pwdForm,
      });
      setPwdMessage(data.message || "Password changed successfully.");
      setPwdForm({ current_password: "", new_password: "", new_password_confirm: "" });
    } catch (err) {
      setPwdError(err.message || "Failed to change password.");
      if (err.data?.errors) {
        setPwdErrors(err.data.errors);
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const joinedLabel = user.date_joined
    ? new Date(user.date_joined).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

  return (
    <div className="container-fluid px-0">
      <div className="row g-4">
        <div className="col-lg-4">
          <div className="cc-card p-4 text-center">
            <div className="mb-3 d-flex justify-content-center">
              {user.profile_picture_url ? (
                <img
                  src={user.profile_picture_url}
                  alt={`${user.full_name} avatar`}
                  className="rounded-circle object-fit-cover border"
                  style={{ width: 112, height: 112 }}
                />
              ) : (
                <div
                  className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold fs-2"
                  style={{ width: 112, height: 112 }}
                  aria-hidden="true"
                >
                  {getInitials(user)}
                </div>
              )}
            </div>

            <h2 className="h5 fw-bold mb-1">{user.full_name}</h2>
            <p className="text-secondary small mb-2">@{user.username}</p>
            <span className="badge text-bg-primary mb-3 text-capitalize">{user.role_label}</span>

            {avatarError && <div className="alert alert-danger py-2 small text-start">{avatarError}</div>}
            {avatarMessage && <div className="alert alert-success py-2 small text-start">{avatarMessage}</div>}

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="d-none"
              onChange={handleAvatarSelected}
            />

            <div className="d-flex flex-column gap-2">
              <button
                type="button"
                className="btn btn-outline-primary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
              >
                <i className="bi bi-upload me-2" aria-hidden="true" />
                {avatarBusy ? "Processing..." : user.profile_picture_url ? "Change Photo" : "Upload Photo"}
              </button>

              {user.profile_picture_url && (
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={handleRemoveAvatar}
                  disabled={avatarBusy}
                >
                  <i className="bi bi-trash me-2" aria-hidden="true" />
                  Remove Photo
                </button>
              )}
            </div>

            <div className="small text-secondary mt-3">
              JPG, PNG, or WEBP · Max 2 MB
            </div>

            <hr className="my-4" />

            <div className="text-start small d-flex flex-column gap-2">
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Account Status</span>
                <span className="fw-medium text-success">Active</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-secondary">Member Since</span>
                <span className="fw-medium">{joinedLabel}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-8 d-flex flex-column gap-4">
          <div className="cc-card p-4">
            <h3 className="h5 fw-semibold mb-1">Personal &amp; Academic Information</h3>
            <p className="text-secondary small mb-4">
              Update your contact and academic details. Role and account status are managed by administrators.
            </p>

            {profileError && <div className="alert alert-danger py-2 small">{profileError}</div>}
            {profileMessage && <div className="alert alert-success py-2 small">{profileMessage}</div>}

            <form onSubmit={handleSaveProfile} noValidate>
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label htmlFor="prof-first-name" className="form-label fw-medium">
                    First Name
                  </label>
                  <input
                    id="prof-first-name"
                    type="text"
                    className={`form-control ${profileErrors.first_name ? "is-invalid" : ""}`}
                    value={form.first_name}
                    onChange={(e) => handleFieldChange("first_name", e.target.value)}
                    required
                  />
                  {profileErrors.first_name && (
                    <div className="invalid-feedback">{profileErrors.first_name}</div>
                  )}
                </div>

                <div className="col-sm-6">
                  <label htmlFor="prof-last-name" className="form-label fw-medium">
                    Last Name
                  </label>
                  <input
                    id="prof-last-name"
                    type="text"
                    className={`form-control ${profileErrors.last_name ? "is-invalid" : ""}`}
                    value={form.last_name}
                    onChange={(e) => handleFieldChange("last_name", e.target.value)}
                    required
                  />
                  {profileErrors.last_name && (
                    <div className="invalid-feedback">{profileErrors.last_name}</div>
                  )}
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label htmlFor="prof-email" className="form-label fw-medium">
                    Email Address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    className={`form-control ${profileErrors.email ? "is-invalid" : ""}`}
                    value={form.email}
                    onChange={(e) => handleFieldChange("email", e.target.value)}
                    required
                  />
                  {profileErrors.email && <div className="invalid-feedback">{profileErrors.email}</div>}
                </div>

                <div className="col-sm-6">
                  <label htmlFor="prof-phone" className="form-label fw-medium">
                    Phone
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    className="form-control"
                    value={form.phone}
                    onChange={(e) => handleFieldChange("phone", e.target.value)}
                  />
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-sm-6">
                  <label htmlFor="prof-department" className="form-label fw-medium">
                    Department
                  </label>
                  <input
                    id="prof-department"
                    type="text"
                    className="form-control"
                    value={form.department}
                    onChange={(e) => handleFieldChange("department", e.target.value)}
                  />
                </div>

                {user.role === "student" && (
                  <>
                    <div className="col-sm-6">
                      <label htmlFor="prof-student-id" className="form-label fw-medium">
                        Student ID
                      </label>
                      <input
                        id="prof-student-id"
                        type="text"
                        className={`form-control ${profileErrors.student_id ? "is-invalid" : ""}`}
                        value={form.student_id}
                        onChange={(e) => handleFieldChange("student_id", e.target.value)}
                      />
                      {profileErrors.student_id && (
                        <div className="invalid-feedback">{profileErrors.student_id}</div>
                      )}
                    </div>
                    <div className="col-sm-6">
                      <label htmlFor="prof-semester" className="form-label fw-medium">
                        Semester
                      </label>
                      <input
                        id="prof-semester"
                        type="text"
                        className="form-control"
                        value={form.semester}
                        onChange={(e) => handleFieldChange("semester", e.target.value)}
                      />
                    </div>
                  </>
                )}

                {user.role === "instructor" && (
                  <div className="col-sm-6">
                    <label htmlFor="prof-designation" className="form-label fw-medium">
                      Designation
                    </label>
                    <input
                      id="prof-designation"
                      type="text"
                      className="form-control"
                      value={form.designation}
                      onChange={(e) => handleFieldChange("designation", e.target.value)}
                    />
                  </div>
                )}
              </div>

              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save Profile Changes"}
              </button>
            </form>
          </div>

          <div className="cc-card p-4">
            <h3 className="h5 fw-semibold mb-1">Change Password</h3>
            <p className="text-secondary small mb-4">
              Choose a strong password that you haven&apos;t used elsewhere. You will stay signed in after updating it.
            </p>

            {pwdError && <div className="alert alert-danger py-2 small">{pwdError}</div>}
            {pwdMessage && <div className="alert alert-success py-2 small">{pwdMessage}</div>}

            <form onSubmit={handleChangePassword} noValidate>
              <div className="mb-3">
                <label htmlFor="pwd-current" className="form-label fw-medium">
                  Current Password
                </label>
                <input
                  id="pwd-current"
                  type="password"
                  className={`form-control ${pwdErrors.current_password ? "is-invalid" : ""}`}
                  value={pwdForm.current_password}
                  onChange={(e) => handlePwdFieldChange("current_password", e.target.value)}
                  required
                  autoComplete="current-password"
                />
                {pwdErrors.current_password && (
                  <div className="invalid-feedback">{pwdErrors.current_password}</div>
                )}
              </div>

              <div className="row g-3 mb-4">
                <div className="col-sm-6">
                  <label htmlFor="pwd-new" className="form-label fw-medium">
                    New Password
                  </label>
                  <input
                    id="pwd-new"
                    type="password"
                    className={`form-control ${pwdErrors.new_password ? "is-invalid" : ""}`}
                    value={pwdForm.new_password}
                    onChange={(e) => handlePwdFieldChange("new_password", e.target.value)}
                    required
                    autoComplete="new-password"
                  />
                  {pwdErrors.new_password && (
                    <div className="invalid-feedback">{pwdErrors.new_password}</div>
                  )}
                </div>

                <div className="col-sm-6">
                  <label htmlFor="pwd-confirm" className="form-label fw-medium">
                    Confirm New Password
                  </label>
                  <input
                    id="pwd-confirm"
                    type="password"
                    className={`form-control ${pwdErrors.new_password_confirm ? "is-invalid" : ""}`}
                    value={pwdForm.new_password_confirm}
                    onChange={(e) => handlePwdFieldChange("new_password_confirm", e.target.value)}
                    required
                    autoComplete="new-password"
                  />
                  {pwdErrors.new_password_confirm && (
                    <div className="invalid-feedback">{pwdErrors.new_password_confirm}</div>
                  )}
                </div>
              </div>

              <button type="submit" className="btn btn-outline-primary" disabled={savingPwd}>
                {savingPwd ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
