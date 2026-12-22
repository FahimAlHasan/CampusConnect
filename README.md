# CampusConnect

**University Academic Management Platform**

CampusConnect is a full-stack web application for managing everyday academic workflows across students, instructors, and administrators. It brings courses, assignments, submissions, grading, announcements, notifications, calendar events, analytics, reports, and search into one role-aware platform.

## Features

### Student

- Register, manage a profile, and update a password.
- Browse courses and enroll with a course code.
- View course materials and assignment requirements.
- Submit and replace assignment files according to course rules.
- Review grades and instructor feedback.
- Follow announcements, notifications, deadlines, and calendar events.
- Track course performance and export a scoped report.

### Instructor

- Create and manage courses and enrollments.
- Publish assignments with deadlines, file rules, and late-submission settings.
- Review submissions, assign marks, and provide written or file feedback.
- Publish course announcements and calendar events.
- Review pending submissions and course performance.
- Export course-scoped reports.

### Administrator

- Create, review, update, activate, and deactivate user accounts.
- Approve instructor registrations and reset account passwords.
- Oversee courses and assign instructors.
- Publish university-wide announcements and calendar events.
- Review platform analytics and export a summary report.

### Shared application features

- Session-based authentication with CSRF protection.
- Role- and course-scoped API access enforced by Django.
- Global search across courses, assignments, announcements, and accessible course materials.
- Light and dark themes with the selected theme saved in the browser.
- Responsive React interface served by Django from the production Vite build.

## Technology

| Area | Technology |
|---|---|
| Backend | Python, Django, Django ORM |
| Frontend | React, JavaScript, Bootstrap 5 |
| Database | PostgreSQL |
| Authentication | Django sessions, password hashing, CSRF |
| API | Django views and JsonResponse; Fetch API |
| Frontend build | Vite |

## Engineering highlights

- Django enforces role and course access on protected API operations, including student submission and grade visibility.
- The API validates user input and uploaded file extension/size on the backend; CSRF is required for state-changing session-authenticated requests.
- A repeatable demo-data command creates realistic records and preserves existing demo passwords unless explicitly asked to reset them.
- Endpoint behavior and permissions are documented in a Postman-ready collection and API reference.

## Architecture

The frontend and backend are maintained in one repository. React calls Django JSON endpoints on the same origin. In normal use, Django serves both the API and the production-built React application; Vite's development server is optional.

| Path | Layer | Responsibility | Key contents and integration |
|---|---|---|---|
| Repository root | Project | Holds shared configuration and project documentation. | README.md, .env.example, .gitignore |
| backend/config/ | Django project | Configures Django, PostgreSQL, middleware, static/media files, and root URL routing. | settings.py, urls.py, wsgi.py, asgi.py |
| backend/manage.py | Backend entry point | Runs Django management commands, migrations, checks, tests, and the local server. | Uses backend/config/settings.py |
| backend/requirements.txt | Backend dependencies | Pins the Python packages needed by the Django backend. | Django, PostgreSQL driver, Pillow, python-dotenv |
| backend/apps/accounts/ | Backend app | Handles users, role-based registration/login, profiles, password changes, and administrator account management. | Custom User model, auth/profile/admin views, serializers, tests |
| backend/apps/courses/ | Backend app | Manages courses, course assignments, student enrollment, enrollment codes, and course materials. | Course, Enrollment, and CourseMaterial models; views and tests |
| backend/apps/assignments/ | Backend app | Manages assignment rules, submissions, file validation, grading, and feedback. | Assignment and Submission models; scoped file download and grading views |
| backend/apps/announcements/ | Backend app | Publishes and lists course-specific and platform-wide announcements. | Role-filtered views, serializers, notification integration |
| backend/apps/notifications/ | Backend app | Creates and serves each user's in-app notifications and read state. | Notification model, event helpers, inbox endpoints |
| backend/apps/academic_calendar/ | Backend app | Manages course and university events and combines them with assignment deadlines. | CalendarEvent model, scoped event APIs |
| backend/apps/analytics/ | Backend app | Builds student, instructor, and administrator analytics from existing academic records. | Role-scoped JSON endpoint; no separate analytics tables |
| backend/apps/reports/ | Backend app | Exports permission-scoped academic data as CSV. | CSV response endpoint; PDF output uses the browser print dialog |
| backend/apps/global_search/ | Backend app | Searches courses, assignments, announcements, and materials visible to the signed-in user. | Role- and enrollment-filtered JSON results |
| backend/apps/core/ | Backend app | Provides shared request/permission helpers, health status, and the React application shell. | Also contains the repeatable seed_demo_data management command |
| backend/apps/*/tests*.py | Backend quality | Tests authentication, permissions, academic workflows, and API behavior. | Run with python manage.py test from backend/ |
| backend/templates/index.html | Integration | Provides the HTML root element and loads built Vite assets using Django's asset manifest. | Rendered by the Django SPA view |
| backend/static/app/ | Generated frontend output | Contains the production-built CSS, JavaScript, fonts, and Vite manifest served by Django. | Generated by npm run build; ignored by Git |
| backend/media/ | Uploaded files | Stores local profile images, course materials, submissions, and feedback files. | Download access is checked by Django views; ignored by Git |
| frontend/src/main.jsx | Frontend entry point | Loads Bootstrap and application styles, then mounts the React app. | Renders App into the root element in index.html |
| frontend/src/App.jsx | Frontend routing | Defines page routes, providers, protected role routes, and lazy-loaded pages. | React Router, AuthContext, ThemeContext |
| frontend/src/components/ | Shared UI | Contains reusable layout, navigation, access guards, and dashboard widgets. | Layout.jsx, ProtectedRoute.jsx, DashboardWidgets.jsx |
| frontend/src/contexts/ | Frontend state | Holds shared authentication and theme state across pages. | AuthContext.jsx and ThemeContext.jsx |
| frontend/src/pages/ | Frontend screens | Implements dashboards and user-facing course, assignment, announcement, calendar, analytics, search, and profile pages. | Calls Django through the API service |
| frontend/src/services/api.js | API integration | Wraps Fetch requests, same-origin session cookies, CSRF headers, and API errors. | Used by pages and shared components |
| frontend/src/assets/ | Frontend styling | Contains application-level Bootstrap overrides and responsive/print styles. | styles.css |
| frontend/vite.config.js | Frontend build | Configures Vite development proxying and production asset output for Django. | Builds into backend/static/app/ |
| frontend/package.json and package-lock.json | Frontend dependencies | Declare and lock React, Bootstrap, icons, and Vite packages. | npm ci installs the locked dependency set |
| docs/API.md | API documentation | Lists endpoint methods, inputs, responses, errors, and permission scope. | Covers the standard Django JSON API |
| docs/postman/CampusConnect.postman_collection.json | API tooling | Provides ready-to-run examples for important authenticated endpoints. | Uses collection variables for base URL, IDs, session CSRF token |

## Run locally

### Prerequisites

- Python
- Node.js and npm
- PostgreSQL

These instructions use PowerShell and assume commands start in the repository root.

### 1. Configure environment variables

~~~powershell
Copy-Item .env.example .env
~~~

Edit .env and set a private Django secret and local PostgreSQL credentials. The file is ignored by Git. Keep its values out of commits and screenshots.

### 2. Create a local PostgreSQL database

Run these statements in psql, using a password you choose:

~~~sql
CREATE DATABASE campusconnect;
CREATE USER campusconnect_user WITH PASSWORD 'choose-a-local-password';
ALTER USER campusconnect_user CREATEDB;
GRANT ALL PRIVILEGES ON DATABASE campusconnect TO campusconnect_user;
\c campusconnect
GRANT ALL ON SCHEMA public TO campusconnect_user;
~~~

Set DB_NAME, DB_USER, and DB_PASSWORD in .env to match. CREATEDB allows Django's test runner to create its temporary test database.

### 3. Install backend dependencies and create tables

~~~powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
~~~

### 4. Load local demo data

~~~powershell
python manage.py seed_demo_data
~~~

The command creates sample accounts and academic records. It is safe to rerun and does not reset existing demo passwords. To restore the documented passwords:

~~~powershell
python manage.py seed_demo_data --reset-demo-passwords
~~~

Demo accounts are for local development only:

| Role | Username | Password |
|---|---|---|
| Administrator | demo_admin | CampusAdminDemo123! |
| Instructor | demo_instructor | CampusInstructorDemo123! |
| Student | demo_student | CampusStudentDemo123! |
| Student | demo_student2 | CampusStudentDemo456! |

### 5. Build the frontend and run Django

From backend/, build the React application:

~~~powershell
cd ..\frontend
npm ci
npm.cmd run build
~~~

Then start Django:

~~~powershell
cd ..\backend
python manage.py runserver
~~~

Open http://127.0.0.1:8000. The production frontend files are generated in backend/static/app/.

For optional frontend hot reload, run npm.cmd run dev from frontend/ while Django is running. Vite proxies API and media requests to Django.

## Tests and checks

From backend/ with the virtual environment active:

~~~powershell
python manage.py test
python manage.py check
python manage.py makemigrations --check --dry-run
~~~

The Django suite covers authentication, role permissions, courses, enrollment, submissions, grading, announcements, notifications, calendar, analytics, reports, search, and the demo-data command. The frontend is currently verified with the Vite production build; there is no separate JavaScript test suite.

## API documentation

- [API reference](docs/API.md): endpoint URLs, HTTP methods, inputs, responses, errors, and access rules.
- [Postman collection](docs/postman/CampusConnect.postman_collection.json): import into Postman and set the baseUrl collection variable.

For Postman, call Get CSRF Token, Log In, then Get CSRF Token again before write requests. Django rotates the CSRF token during login. Keep Postman's session cookie jar enabled and use a development database for requests that change data.

## Project notes

- CSV reports are returned as downloads. The PDF action on Analytics opens the browser print dialog, where the user can choose Save as PDF.
- Uploaded files are stored locally during development and are excluded from Git.
