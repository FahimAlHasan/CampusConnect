import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiRequest } from "../services/api";

const SECTIONS = [
  { key: "courses", label: "Courses", icon: "bi-journal-bookmark" },
  { key: "assignments", label: "Assignments", icon: "bi-file-earmark-text" },
  { key: "announcements", label: "Announcements", icon: "bi-megaphone" },
  { key: "materials", label: "Course materials", icon: "bi-folder2-open" },
];

export default function GlobalSearchPage() {
  const [searchParams] = useSearchParams();
  const query = (searchParams.get("q") || "").trim();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    if (query.length < 2) {
      setError("Enter at least 2 characters in the search box.");
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    apiRequest(`/api/search/?q=${encodeURIComponent(query)}`)
      .then((result) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(err.message || "Search could not be completed."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);

  return (
    <div className="container-fluid px-0">
      <div className="mb-4">
        <h2 className="h4 fw-bold mb-1">Search results</h2>
        {query && <p className="small text-secondary mb-0">Results for <strong>{query}</strong></p>}
      </div>
      {loading ? <div className="cc-card p-5 text-center text-secondary"><span className="spinner-border spinner-border-sm me-2" role="status" />Searching...</div> : error ? <div className="alert alert-warning" role="status">{error}</div> : data?.count === 0 ? <div className="cc-card p-5 text-center"><h3 className="h6 fw-semibold">No results found</h3><p className="small text-secondary mb-0">Try another course, assignment, announcement, or material title.</p></div> : data && (
        <div className="d-flex flex-column gap-4">
          {SECTIONS.map((section) => {
            const items = data.results[section.key] || [];
            if (!items.length) return null;
            return (
              <section key={section.key}>
                <h3 className="h6 fw-semibold mb-2"><i className={`bi ${section.icon} me-2 text-primary`} aria-hidden="true" />{section.label}<span className="text-secondary fw-normal ms-2">{items.length}</span></h3>
                <div className="d-flex flex-column gap-2">
                  {items.map((item) => (
                    <Link className="cc-card p-3 text-decoration-none text-reset" to={item.url} key={`${item.type}-${item.id}`}>
                      <div className="d-flex justify-content-between align-items-start gap-3">
                        <div className="min-w-0">
                          <div className="fw-semibold">{item.title}</div>
                          {item.detail && <div className="small text-secondary mt-1">{item.detail}</div>}
                        </div>
                        {item.course_code && <span className="badge text-bg-light flex-shrink-0">{item.course_code}</span>}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
