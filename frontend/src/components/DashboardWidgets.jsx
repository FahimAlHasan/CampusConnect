import { Link } from "react-router-dom";

export function DashboardMetric({ label, value, detail, icon, to }) {
  const card = (
    <div className="cc-card p-3 h-100">
      <div className="d-flex align-items-center justify-content-between mb-2">
        <span className="small text-secondary fw-semibold">{label}</span>
        <i className={`bi ${icon} text-primary`} aria-hidden="true" />
      </div>
      <div className="h4 fw-bold mb-1">{value}</div>
      {detail && <div className="small text-secondary">{detail}</div>}
    </div>
  );
  return to ? <Link to={to} className="text-decoration-none text-reset">{card}</Link> : card;
}

export function DashboardPanel({ title, icon, to, items, emptyText, children }) {
  return (
    <section className="cc-card p-4 h-100">
      <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
        <h3 className="h6 fw-semibold mb-0"><i className={`bi ${icon} text-primary me-2`} aria-hidden="true" />{title}</h3>
        {to && <Link className="small text-decoration-none" to={to}>View all</Link>}
      </div>
      {children || (items?.length ? (
        <div className="d-flex flex-column gap-2">
          {items.map((item) => (
            item.url || to ? (
              <Link className="d-flex justify-content-between align-items-start gap-3 p-2 rounded text-decoration-none text-reset dashboard-list-item" to={item.url || to} key={item.key}>
                <div className="min-w-0"><div className="small fw-semibold text-truncate">{item.title}</div>{item.subtitle && <div className="small text-secondary text-truncate">{item.subtitle}</div>}</div>
                {item.date && <span className="small text-secondary text-nowrap">{item.date}</span>}
              </Link>
            ) : (
              <div className="d-flex justify-content-between align-items-start gap-3 p-2" key={item.key}>
                <div className="min-w-0"><div className="small fw-semibold text-truncate">{item.title}</div>{item.subtitle && <div className="small text-secondary text-truncate">{item.subtitle}</div>}</div>
                {item.date && <span className="small text-secondary text-nowrap">{item.date}</span>}
              </div>
            )
          ))}
        </div>
      ) : <p className="small text-secondary mb-0">{emptyText}</p>)}
    </section>
  );
}
