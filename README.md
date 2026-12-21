# CampusConnect — University Academic Management Platform

A web-based University Academic Management Platform for students, instructors, and administrators, built with Django, PostgreSQL, React, Vite, and Bootstrap 5.

> **Current Status:** Feature 1 (Project Foundation & Django–React Integration) is complete. Features are built incrementally one step at a time.

## Technology Stack

- **Backend:** Python, Django, Django ORM, session-based authentication, CSRF protection, standard Django views + `JsonResponse` (no DRF, no JWT)
- **Frontend:** React, JavaScript, Vite, Bootstrap 5, React Context API (no Redux/Zustand, no Tailwind)
- **Database:** PostgreSQL

## Repository Structure

```text
├── backend/
│   ├── config/          # Django settings, URLs, WSGI, ASGI
│   ├── apps/
│   │   └── core/        # Health endpoint, Vite asset loader, SPA shell view, tests
│   ├── templates/       # index.html (loads built React assets)
│   ├── static/          # static/app/ contains gitignored Vite build output
│   ├── media/           # Uploaded files (gitignored)
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── assets/      # Custom CSS overrides
│   │   ├── components/  # Layout shell (sidebar, topbar, theme toggle)
│   │   ├── contexts/    # ThemeContext (light/dark mode)
│   │   ├── pages/       # HomePage
│   │   ├── services/    # Fetch API wrapper with CSRF support
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── .env.example
├── .gitignore
└── README.md
```

## Local Development Setup

### 1. Environment Variables

Copy `.env.example` to `.env` in the repository root and replace the placeholder values:

```powershell
Copy-Item .env.example .env
```

Never commit `.env` or real passwords.

### 2. PostgreSQL Database Setup

Open SQL Shell (`psql`) or run `C:\Program Files\PostgreSQL\19\bin\psql.exe -U postgres` and create a local database and user (choose your own strong local password):

```sql
CREATE DATABASE campusconnect;
CREATE USER campusconnect_user WITH PASSWORD 'your_local_password';
ALTER USER campusconnect_user CREATEDB;
GRANT ALL PRIVILEGES ON DATABASE campusconnect TO campusconnect_user;
\c campusconnect
GRANT ALL ON SCHEMA public TO campusconnect_user;
```

*(Note: `CREATEDB` lets Django's test runner create and remove a temporary `test_campusconnect` database during local testing.)*

Put matching `DB_NAME`, `DB_USER`, and `DB_PASSWORD` values in your root `.env`.

### 3. Backend Setup (Python virtual environment)

From the repository root:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

> **Note:** Do not run `python manage.py migrate` yet — Feature 2 will establish the custom `User` model first before running the initial migration.

### 4. Frontend Build (served by Django)

From `frontend/` (note: if PowerShell blocks `npm`, use `npm.cmd`):

```powershell
cd frontend
npm.cmd install
npm.cmd run build
```

This builds React into `backend/static/app/`, which is ignored by Git and served directly by Django.

### 5. Run the Application (Single Server)

From `backend/` (with `venv` activated):

```powershell
python manage.py runserver
```

Open `http://127.0.0.1:8000` in your browser.

*(Optional)* For live frontend hot-reload during heavy UI edits, you may run `npm.cmd run dev` inside `frontend/` alongside Django; Vite proxies `/api` and `/media` to `http://127.0.0.1:8000`.

## Running Tests

From `backend/`:

```powershell
.\venv\Scripts\python.exe manage.py test
```

## Troubleshooting

- **PowerShell blocks `npm.ps1`:** Use `npm.cmd` instead of `npm`, or run commands in Command Prompt / Git Bash.
- **PostgreSQL `psql` not recognized:** Add `C:\Program Files\PostgreSQL\19\bin` to your user `PATH`, or invoke `"C:\Program Files\PostgreSQL\19\bin\psql.exe"` directly.
- **"React frontend build has not been generated yet":** Run `npm.cmd run build` inside `frontend/` and refresh `http://127.0.0.1:8000`.
