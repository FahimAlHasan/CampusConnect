# CampusConnect JSON API

The frontend and Django server share the same origin. API views use ordinary Django views and `JsonResponse`; Django REST Framework and token authentication are not used.

## Authentication and common responses

- Use `GET /api/auth/csrf/` first. It returns a `csrfToken` and sets Django's CSRF cookie.
- Use `POST /api/auth/login/` to create a session. Keep the returned session cookie for later requests. Django rotates the CSRF token at login, so call `GET /api/auth/csrf/` again after login before sending write requests.
- For `POST`, `PUT`, `PATCH`, and `DELETE`, send `X-CSRFToken` with the token returned above. Send JSON with `Content-Type: application/json`, except file uploads, which use `multipart/form-data`.
- The session cookie and CSRF token are required for protected writes. `GET` requests use the session cookie.
- Common errors: `400` invalid request or validation error; `401` no authenticated session; `403` role or object permission denied; `404` record not found; `405` unsupported HTTP method.
- JSON validation failures generally return `{"error":"Please fix the validation errors.","errors":{"field":"reason"}}`. Endpoint-specific errors return `{"error":"..."}`.

## Endpoint reference

### Health and authentication

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/health/` | Public | None | `status` and service health information |
| `GET /api/auth/csrf/` | Public | None | `csrfToken`; sets the CSRF cookie |
| `POST /api/auth/register/` | Public; self-registration accepts student or instructor | JSON: `username`, `email`, `password`, optional `password_confirm`, `first_name`, `last_name`, `role`; profile fields are optional | `user`, `pending_approval`, `message`; instructor registration remains pending |
| `POST /api/auth/login/` | Public | JSON: `identifier` (email or username) and `password` | `user`, `message`; sets session cookie |
| `POST /api/auth/logout/` | Logged in; CSRF required | Empty JSON body | `message`; clears session |
| `GET /api/auth/me/` | Logged in | None | Current `user` |

Registration and login return `400` for missing/invalid input, `401` for invalid credentials, and `403` for pending, rejected, or deactivated accounts.

### Profile and user administration

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/profile/` | Logged in | None | Current user's `user` profile |
| `PUT` or `PATCH /api/profile/` | Logged in; CSRF | JSON with editable name, email, phone, and academic/profile fields | Updated `user` |
| `POST /api/profile/avatar/` | Logged in; CSRF | Multipart field `profile_picture` | Updated `user` |
| `DELETE /api/profile/avatar/` | Logged in; CSRF | None | `message`, updated `user` |
| `GET /api/profile/avatar/{user_id}/` | Logged in | Path `user_id` | Image file; `404` if absent |
| `POST /api/profile/change-password/` | Logged in; CSRF | JSON: `current_password`, `new_password`, `new_password_confirm` | `message` |
| `GET /api/admin/users/` | Administrator only | Optional query: `q`, `role`, `approval_status`, `is_active` | `users`, `summary` |
| `POST /api/admin/users/` | Administrator only; CSRF | JSON with username, email, name, role, password and optional profile fields | Created `user` |
| `GET`, `PUT`, or `PATCH /api/admin/users/{user_id}/` | Administrator only; CSRF for writes | GET has no body; writes accept account/profile fields and optional `is_active` | `user` or `message` |
| `POST /api/admin/users/{user_id}/approve/` | Administrator only; CSRF | None | Updated instructor `user` |
| `POST /api/admin/users/{user_id}/reject/` | Administrator only; CSRF | None | Updated instructor `user` |
| `POST /api/admin/users/{user_id}/reset-password/` | Administrator only; CSRF | JSON: `new_password`, `new_password_confirm` | `message` |

Admin user operations return `403` for non-admin accounts and `404` when the requested user is missing.

### Courses, enrollment, and materials

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/courses/` | Logged in; results scoped by role | Optional `q`, `semester`, `academic_year`, `is_active`, `instructor_id`, `enrolled_only` | `courses`, `count` |
| `POST /api/courses/` | Administrator or instructor managing own course creation; CSRF | JSON: `title`, `code`, `description`, `semester`, `academic_year`, optional `instructor_id`, dates, `is_active` | Created `course` |
| `GET`, `PUT`, `PATCH`, or `DELETE /api/courses/{course_id}/` | Administrator or managing instructor; students can view active courses | Writes accept course fields; CSRF required | `course` or `message` |
| `POST /api/courses/enroll/` | Student only; CSRF | JSON: `enrollment_code` | Enrolled `course` and `enrollment` |
| `GET /api/courses/instructors/` | Administrator only | None | `instructors` |
| `GET /api/courses/available-students/?course_id={id}&q={text}` | Administrator or managing instructor | Required `course_id`; optional search `q` | `students`, `count` |
| `GET` or `POST /api/courses/{course_id}/students/` | Administrator or managing instructor; CSRF for POST | POST JSON: `student_id` or `identifier` (username, email, or student ID) | `students` or new `enrollment` |
| `DELETE /api/courses/{course_id}/students/{student_id}/` | Administrator or managing instructor; CSRF | None | `message` |
| `POST /api/courses/{course_id}/regenerate-code/` | Administrator or managing instructor; CSRF | None | New `enrollment_code` |
| `GET /api/courses/{course_id}/materials/` | Admin, managing instructor, or enrolled student | None | `materials`, `count` |
| `POST /api/courses/{course_id}/materials/` | Admin or managing instructor; CSRF | Multipart: `title`, optional `description`, `file` | New `material` |
| `GET /api/courses/{course_id}/materials/{material_id}/download/` | Admin, managing instructor, or enrolled student | None | Attachment file |
| `DELETE /api/courses/{course_id}/materials/{material_id}/` | Admin or managing instructor; CSRF | None | `message` |

Student course listings expose active courses; assignment and material access requires enrollment. Enrollment codes are only included for administrators and managing instructors.

### Assignments, submissions, and grading

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/assignments/` | Logged in; students see enrolled courses, instructors see managed courses, admins see all | Optional `q`, `course_id`, `upcoming_only` | `assignments`, `count` |
| `POST /api/assignments/` | Administrator or managing instructor; CSRF | JSON or multipart assignment fields: title, course, description, instructions, deadline, `max_marks`, file rules and optional `reference_file` | Created `assignment` |
| `GET`, `PUT`, `PATCH`, or `DELETE /api/assignments/{assignment_id}/` | Student must be enrolled; instructor must manage course; admin has platform access | Writes accept assignment fields; CSRF required | `assignment` or `message` |
| `POST /api/assignments/{assignment_id}/reference-file/` | Administrator or managing instructor; CSRF | Multipart `reference_file` | Updated `assignment` |
| `DELETE /api/assignments/{assignment_id}/reference-file/` | Administrator or managing instructor; CSRF | None | Updated `assignment` |
| `GET /api/assignments/{assignment_id}/reference-file/download/` | Student enrolled in course, managing instructor, or admin | None | Attachment file |
| `GET /api/assignments/{assignment_id}/submissions/` | Student sees own submission; managing instructor/admin sees course submissions | None | `submissions`, `count` |
| `POST /api/assignments/{assignment_id}/submissions/` | Enrolled student; CSRF | Multipart `file` | Created or replaced `submission` |
| `POST` or `PATCH /api/assignments/{assignment_id}/submissions/{submission_id}/grade/` | Managing instructor or admin; CSRF | JSON or multipart: `marks`, optional `feedback`, optional `feedback_file`, optional `remove_feedback_file` | Updated `submission` |
| `GET /api/assignments/{assignment_id}/submissions/{submission_id}/download/` | Managing instructor or admin; CSRF not required for GET | None | Submission attachment |
| `GET /api/assignments/{assignment_id}/submissions/{submission_id}/feedback-download/` | Owning student, managing instructor, or admin | None | Feedback attachment |

Submission replacement and late submission rules are checked on the server. File size and configured extensions are validated server-side. Marks must be numeric and within the assignment's maximum.

### Announcements and notifications

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/announcements/?q={text}` | Logged in; student and instructor results are scope-filtered | Optional title/content query `q` | `announcements`, `count` |
| `POST /api/announcements/` | Administrator for platform-wide; instructor for own course; CSRF | JSON: `title`, `content`, optional `course_id` | Created `announcement` |
| `PUT`, `PATCH`, or `DELETE /api/announcements/{announcement_id}/` | Administrator or publishing/managing instructor; CSRF | Update JSON fields for PUT/PATCH; none for DELETE | Updated `announcement` or `message` |
| `GET /api/notifications/` | Logged in; own notifications only | Optional `unread_only=true` | `notifications`, `count`, `unread_count` |
| `POST /api/notifications/read-all/` | Logged in; CSRF | None | `updated`, `unread_count` |
| `PATCH /api/notifications/{notification_id}/` | Notification recipient only; CSRF | JSON: `is_read` boolean | Updated `notification` |

### Calendar, analytics, reports, and global search

| Method and URL | Authentication / permission | Request | Successful response |
|---|---|---|---|
| `GET /api/calendar/` | Logged in; events scoped by role and enrollment | None | `events`, `count` (includes assignment deadlines) |
| `POST /api/calendar/` | Administrator for university-wide events; instructor for managed course events; CSRF | JSON: `title`, `starts_at`, `ends_at`, optional `description`, `event_type`, `course_id` | Created `event` |
| `PUT`, `PATCH`, or `DELETE /api/calendar/{event_id}/` | Administrator or managing instructor for a course event; CSRF | Update JSON for PUT/PATCH; none for DELETE | Updated `event` or `message` |
| `GET /api/analytics/` | Logged in; response is role-scoped | None | Role-specific `summary` and course, grade, or platform metrics |
| `GET /api/reports/export/?format=csv` | Logged in; CSV rows are role-scoped | Optional `format`, currently only `csv` | Downloadable CSV attachment; unsupported format returns `400` |
| `GET /api/search/?q={text}` | Logged in; results respect role and course permissions | Required query `q`, 2–100 characters | `query`, grouped `results`, total `count`; up to 8 results per group |

## Postman

Import [`CampusConnect.postman_collection.json`](postman/CampusConnect.postman_collection.json). Set `baseUrl` if the local server uses a different address. Send **Get CSRF Token**, then **Log In**, then **Get CSRF Token** again because Django rotates the CSRF token at login. Postman retains Django's cookies for the collection; write requests include the collection's refreshed `csrfToken` variable as `X-CSRFToken`. Requests that mutate data should be run against a development database.
