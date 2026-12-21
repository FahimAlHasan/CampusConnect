import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useTheme } from "../contexts/ThemeContext";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: "bi-grid-1x2" },
];

export default function Layout({ children, title = "CampusConnect" }) {
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="cc-shell">
      {sidebarOpen && <div className="cc-sidebar-backdrop d-lg-none" onClick={closeSidebar} />}

      <aside className={`cc-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Main navigation">
        <a href="/" className="cc-sidebar-brand">
          <span className="cc-brand-badge">
            <i className="bi bi-mortarboard-fill" aria-hidden="true" />
          </span>
          <span>CampusConnect</span>
        </a>

        <nav className="p-3 d-flex flex-column gap-1 flex-grow-1">
          <div className="small text-uppercase text-secondary fw-semibold px-2 mb-1">
            Platform
          </div>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) => `cc-nav-link ${isActive ? "active" : ""}`}
              onClick={closeSidebar}
            >
              <i className={`bi ${item.icon}`} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          ))}

          <div className="small text-uppercase text-secondary fw-semibold px-2 mt-4 mb-1">
            Coming Next
          </div>
          <div className="cc-nav-link opacity-50 pe-none">
            <i className="bi bi-book" aria-hidden="true" />
            <span>Courses</span>
          </div>
          <div className="cc-nav-link opacity-50 pe-none">
            <i className="bi bi-file-earmark-text" aria-hidden="true" />
            <span>Assignments</span>
          </div>
          <div className="cc-nav-link opacity-50 pe-none">
            <i className="bi bi-calendar3" aria-hidden="true" />
            <span>Calendar</span>
          </div>
          <div className="cc-nav-link opacity-50 pe-none">
            <i className="bi bi-bar-chart" aria-hidden="true" />
            <span>Analytics</span>
          </div>
        </nav>

        <div className="p-3 border-top border-secondary-subtle small text-secondary">
          <div className="fw-semibold text-body">Foundation Ready</div>
          <div>Django + React + Bootstrap 5</div>
        </div>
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
