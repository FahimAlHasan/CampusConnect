import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { getDashboardPath, useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { apiRequest } from "../services/api";

const ROLE_COMING_SOON = {
  student: [
    { label: "Grades", icon: "bi-award" },
  ],
  instructor: [
    { label: "Submissions", icon: "bi-inbox" },
  ],
  admin: [
    { label: "Reports", icon: "bi-file-earmark-bar-graph" },
  ],
};

export default function Layout({ children, title = "CampusConnect" }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    setSearchText(new URLSearchParams(location.search).get("q") || "");
  }, [location.search]);

  const closeSidebar = () => setSidebarOpen(false);
  const dashboardPath = user ? getDashboardPath(user.role) : "/";
  const comingSoon = ROLE_COMING_SOON[user?.role] || [];

  useEffect(() => {
    let active = true;
    const refreshUnread = async () => {
      try {
        const data = await apiRequest("/api/notifications/");
        if (active) setUnreadNotifications(data.unread_count || 0);
      } catch {
        if (active) setUnreadNotifications(0);
      }
    };
    refreshUnread();
    window.addEventListener("campusconnect-notifications-updated", refreshUnread);
    return () => {
      active = false;
      window.removeEventListener("campusconnect-notifications-updated", refreshUnread);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleSearch = (event) => {
    event.preventDefault();
    navigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
  };

  return (
    <div className="cc-shell">
      {sidebarOpen && <div className="cc-sidebar-backdrop d-lg-none" onClick={closeSidebar} />}

      <aside className={`cc-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Main navigation">
        <NavLink to={dashboardPath} className="cc-sidebar-brand" onClick={closeSidebar}>
          <span className="cc-brand-badge">
            <i className="bi bi-mortarboard-fill" aria-hidden="true" />
          </span>
          <span>CampusConnect</span>
        </NavLink>

        <nav className="p-3 d-flex flex-column gap-1 flex-grow-1">
          <div className="small text-uppercase text-secondary fw-semibold px-2 mb-1">
            Platform
          </div>
          <NavLink
            to={dashboardPath}
            end
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-grid-1x2" aria-hidden="true" />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/courses"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-journal-bookmark" aria-hidden="true" />
            <span>Courses</span>
          </NavLink>

          <NavLink
            to="/assignments"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-file-earmark-text" aria-hidden="true" />
            <span>Assignments</span>
          </NavLink>

          <NavLink
            to="/announcements"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-megaphone" aria-hidden="true" />
            <span>Announcements</span>
          </NavLink>

          <NavLink
            to="/notifications"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-bell" aria-hidden="true" />
            <span>Notifications</span>
            {unreadNotifications > 0 && <span className="badge rounded-pill text-bg-primary ms-auto">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
          </NavLink>

          <NavLink
            to="/calendar"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-calendar3" aria-hidden="true" />
            <span>Calendar</span>
          </NavLink>

          <NavLink
            to="/analytics"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-bar-chart-line" aria-hidden="true" />
            <span>Analytics</span>
          </NavLink>

          {user?.role === "admin" && (
            <NavLink
              to="/admin-users"
              className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
              onClick={closeSidebar}
            >
              <i className="bi bi-people" aria-hidden="true" />
              <span>Users &amp; Approvals</span>
            </NavLink>
          )}

          <NavLink
            to="/profile"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-person-circle" aria-hidden="true" />
            <span>Profile &amp; Settings</span>
          </NavLink>

          <NavLink
            to="/status"
            className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
            onClick={closeSidebar}
          >
            <i className="bi bi-activity" aria-hidden="true" />
            <span>System Status</span>
          </NavLink>

          {comingSoon.length > 0 && (
            <>
              <div className="small text-uppercase text-secondary fw-semibold px-2 mt-4 mb-1">
                Coming Next
              </div>
              {comingSoon.map((item) => (
                <div className="cc-nav-link opacity-50 pe-none" key={item.label}>
                  <i className={`bi ${item.icon}`} aria-hidden="true" />
                  <span>{item.label}</span>
                </div>
              ))}
            </>
          )}
        </nav>

        {user && (
          <div className="p-3 border-top border-secondary-subtle">
            <div className="d-flex align-items-center gap-2 mb-2">
              {user.profile_picture_url ? (
                <img
                  src={user.profile_picture_url}
                  alt=""
                  className="rounded-circle object-fit-cover border flex-shrink-0"
                  style={{ width: 34, height: 34 }}
                />
              ) : (
                <div
                  className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-semibold small flex-shrink-0"
                  style={{ width: 34, height: 34 }}
                  aria-hidden="true"
                >
                  {(user.full_name || user.username || "U").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="text-truncate">
                <div className="fw-semibold small text-truncate">{user.full_name}</div>
                <div className="text-secondary small text-capitalize">{user.role_label}</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm w-100"
              onClick={handleLogout}
            >
              <i className="bi bi-box-arrow-right me-2" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        )}
      </aside>

      <div className="cc-main">
        <header className="cc-topbar">
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm d-lg-none"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              <i className="bi bi-list fs-5" aria-hidden="true" />
            </button>
            <h1 className="h5 mb-0 fw-semibold">{title}</h1>
          </div>

          <div className="d-flex align-items-center gap-2">
            <form className="d-flex me-1" role="search" onSubmit={handleSearch}>
              <label className="visually-hidden" htmlFor="global-search-input">Search CampusConnect</label>
              <div className="input-group input-group-sm" style={{ width: "clamp(150px, 24vw, 270px)" }}>
                <input
                  id="global-search-input"
                  type="search"
                  className="form-control"
                  placeholder="Search courses, assignments..."
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  maxLength={100}
                />
                <button className="btn btn-outline-primary" type="submit" aria-label="Search">
                  <i className="bi bi-search" aria-hidden="true" />
                </button>
              </div>
            </form>
            {user && (
              <span className="badge text-bg-secondary d-none d-md-inline-block text-capitalize">
                {user.role_label}
              </span>
            )}
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              <i
                className={`bi ${theme === "dark" ? "bi-sun-fill" : "bi-moon-stars-fill"}`}
                aria-hidden="true"
              />
              <span className="d-none d-sm-inline">
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </span>
            </button>
          </div>
        </header>

        <main className="p-3 p-md-4 flex-grow-1">{children}</main>
      </div>
    </div>
  );
}
