import { useEffect, useState } from "react";
import { apiRequest } from "../services/api";

function MetricCard({ label, value, detail, icon }) {
  return (
    <div className="cc-card p-3 h-100">
      <div className="d-flex align-items-center justify-content-between mb-2">
        <span className="small text-secondary fw-semibold">{label}</span>
        <i className={`bi ${icon} text-primary`} aria-hidden="true" />
      </div>
      <div className="h4 fw-bold mb-1">{value}</div>
      {detail && <div className="small text-secondary">{detail}</div>}
    </div>
  );
}

function ProgressValue({ value, label }) {
  const numeric = Number(value || 0);
  return (
    <div className="min-w-0">
      <div className="d-flex justify-content-between small mb-1"><span>{label}</span><span>{numeric}%</span></div>
      <div className="progress" role="progressbar" aria-label={label} aria-valuenow={numeric} aria-valuemin="0" aria-valuemax="100" style={{ height: "0.45rem" }}>
        <div className="progress-bar" style={{ width: `${Math.min(100, Math.max(0, numeric))}%` }} />
      </div>
    </div>
  );
}

function StudentAnalytics({ data }) {
  const summary = data.summary;
  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><MetricCard label="Courses" value={summary.course_count} detail="Enrolled courses" icon="bi-journal-bookmark" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Assignments submitted" value={`${summary.submitted_count} / ${summary.assignment_count}`} detail={`${summary.completion_percentage}% completion`} icon="bi-check2-square" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Graded assignments" value={summary.graded_count} detail="Grades available" icon="bi-award" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Average performance" value={summary.average_percentage === null ? "—" : `${summary.average_percentage}%`} detail="Average of graded assignment percentages" icon="bi-graph-up" /></div>
      </div>

      <section className="cc-card p-4 mb-3">
        <h3 className="h6 fw-semibold mb-3">Course performance</h3>
        {data.courses.length === 0 ? <p className="small text-secondary mb-0">Enroll in courses to see your academic progress.</p> : (
          <div className="table-responsive"><table className="table align-middle mb-0">
            <thead><tr><th>Course</th><th>Assignments submitted</th><th>Graded</th><th>Average</th></tr></thead>
            <tbody>{data.courses.map((course) => <tr key={course.course_id}><td><div className="fw-medium">{course.course_code}</div><div className="small text-secondary">{course.course_title}</div></td><td>{course.submitted_count} / {course.assignment_count}</td><td>{course.graded_count}</td><td>{course.average_percentage === null ? "—" : `${course.average_percentage}%`}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>

      <section className="cc-card p-4">
        <h3 className="h6 fw-semibold mb-3">Recent grades</h3>
        {data.recent_grades.length === 0 ? <p className="small text-secondary mb-0">Your grades will appear here after instructors review submissions.</p> : (
          <div className="table-responsive"><table className="table table-sm align-middle mb-0">
            <thead><tr><th>Assignment</th><th>Course</th><th>Marks</th><th>Percentage</th><th>Graded</th></tr></thead>
            <tbody>{data.recent_grades.map((grade) => <tr key={grade.assignment_id}><td>{grade.assignment_title}</td><td>{grade.course_code}</td><td>{grade.marks} / {grade.max_marks}</td><td>{grade.percentage}%</td><td>{grade.graded_at ? new Date(grade.graded_at).toLocaleDateString() : "—"}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}

function InstructorAnalytics({ data }) {
  const summary = data.summary;
  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><MetricCard label="Managed courses" value={summary.course_count} detail="Courses you manage" icon="bi-journal-bookmark" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Students" value={summary.student_count} detail="Across managed courses" icon="bi-people" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Submissions" value={`${summary.submission_count} / ${summary.expected_submissions}`} detail={`${summary.completion_percentage}% submitted`} icon="bi-inbox" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Assignments" value={summary.assignment_count} detail="Across managed courses" icon="bi-file-earmark-text" /></div>
      </div>

      {data.courses.length === 0 ? <div className="cc-card p-5 text-center"><h3 className="h6 fw-semibold">No managed courses</h3><p className="small text-secondary mb-0">Course analytics will appear here when you manage a course.</p></div> : (
        <div className="d-flex flex-column gap-3">
          {data.courses.map((course) => <section className="cc-card p-4" key={course.course_id}>
            <div className="d-flex flex-column flex-lg-row justify-content-between gap-3 mb-3">
              <div><span className="badge text-bg-info mb-2">{course.course_code}</span><h3 className="h5 fw-semibold mb-0">{course.course_title}</h3></div>
              <div className="row g-2 flex-grow-1" style={{ maxWidth: "720px" }}>
                <div className="col-6 col-xl-3"><div className="small text-secondary">Course average</div><div className="fw-semibold">{course.average_percentage === null ? "—" : `${course.average_percentage}%`}</div></div>
                <div className="col-6 col-xl-3"><div className="small text-secondary">Highest</div><div className="fw-semibold">{course.highest_percentage === null ? "—" : `${course.highest_percentage}%`}</div></div>
                <div className="col-6 col-xl-3"><div className="small text-secondary">Lowest</div><div className="fw-semibold">{course.lowest_percentage === null ? "—" : `${course.lowest_percentage}%`}</div></div>
                <div className="col-6 col-xl-3"><div className="small text-secondary">Submission rate</div><div className="fw-semibold">{course.completion_percentage}%</div></div>
              </div>
            </div>
            <ProgressValue value={course.completion_percentage} label={`${course.submission_count} of ${course.expected_submissions} submissions received`} />
            <h4 className="h6 fw-semibold mt-4 mb-2">Student performance</h4>
            {course.students.length === 0 ? <p className="small text-secondary mb-0">No students are enrolled yet.</p> : (
              <div className="table-responsive"><table className="table table-sm align-middle mb-0">
                <thead><tr><th>Student</th><th>Submitted</th><th>Graded</th><th>Average</th></tr></thead>
                <tbody>{course.students.map((student) => <tr key={student.student_id}><td><div className="fw-medium">{student.student_name}</div>{student.student_code && <div className="small text-secondary">{student.student_code}</div>}</td><td>{student.submitted_count} / {student.assignment_count}</td><td>{student.graded_count}</td><td>{student.average_percentage === null ? "—" : `${student.average_percentage}%`}</td></tr>)}</tbody>
              </table></div>
            )}
          </section>)}
        </div>
      )}
    </>
  );
}

function AdminAnalytics({ data }) {
  const summary = data.summary;
  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3"><MetricCard label="Users" value={summary.users_total} detail={`${summary.active_users} active`} icon="bi-people" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Courses" value={summary.courses_total} detail={`${summary.active_courses} active`} icon="bi-journal-bookmark" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Assignments" value={summary.assignments} detail="Published platform-wide" icon="bi-file-earmark-text" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard label="Submissions graded" value={`${summary.graded_submissions} / ${summary.submissions}`} detail={`${summary.grading_percentage}% graded`} icon="bi-award" /></div>
      </div>
      <div className="row g-3">
        <div className="col-lg-6"><section className="cc-card p-4 h-100"><h3 className="h6 fw-semibold mb-3">Users by role</h3><div className="d-flex flex-column gap-3"><ProgressValue value={summary.users_total ? Math.round(summary.students * 100 / summary.users_total) : 0} label={`${summary.students} students`} /><ProgressValue value={summary.users_total ? Math.round(summary.instructors * 100 / summary.users_total) : 0} label={`${summary.instructors} instructors`} /><ProgressValue value={summary.users_total ? Math.round(summary.administrators * 100 / summary.users_total) : 0} label={`${summary.administrators} administrators`} /></div></section></div>
        <div className="col-lg-6"><section className="cc-card p-4 h-100"><h3 className="h6 fw-semibold mb-3">Academic activity</h3><div className="row g-3"><div className="col-6"><div className="small text-secondary">Announcements</div><div className="h4 fw-bold">{summary.announcements}</div></div><div className="col-6"><div className="small text-secondary">Calendar events</div><div className="h4 fw-bold">{summary.calendar_events}</div></div><div className="col-6"><div className="small text-secondary">Notifications created</div><div className="h4 fw-bold">{summary.notifications}</div></div><div className="col-6"><div className="small text-secondary">Submissions</div><div className="h4 fw-bold">{summary.submissions}</div></div></div></section></div>
      </div>
    </>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/analytics/")
      .then((result) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(err.message || "Could not load analytics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div><h2 className="h4 fw-bold mb-1">Academic Analytics</h2><p className="small text-secondary mb-0">Performance and activity metrics based on available course data.</p></div>
        {data && !loading && !error && <div className="d-flex gap-2 report-actions">
          <a className="btn btn-outline-primary" href="/api/reports/export/?format=csv"><i className="bi bi-filetype-csv me-2" aria-hidden="true" />Export CSV</a>
          <button className="btn btn-primary" type="button" onClick={() => window.print()}><i className="bi bi-filetype-pdf me-2" aria-hidden="true" />Print / Save PDF</button>
        </div>}
      </div>
      {loading ? <div className="cc-card p-5 text-center text-secondary"><span className="spinner-border spinner-border-sm me-2" role="status" />Loading analytics...</div> : error ? <div className="alert alert-danger" role="alert">{error}</div> : data?.role === "student" ? <StudentAnalytics data={data} /> : data?.role === "instructor" ? <InstructorAnalytics data={data} /> : data && <AdminAnalytics data={data} />}
    </div>
  );
}
