import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider, getDashboardPath, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUsersPage from "./pages/AdminUsersPage";
import AnnouncementsPage from "./pages/AnnouncementsPage";
import AssignmentDetailPage from "./pages/AssignmentDetailPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import CalendarPage from "./pages/CalendarPage";
import CourseDetailPage from "./pages/CourseDetailPage";
import CoursesPage from "./pages/CoursesPage";
import HomePage from "./pages/HomePage";
import InstructorDashboard from "./pages/InstructorDashboard";
import LoginPage from "./pages/LoginPage";
import NotificationsPage from "./pages/NotificationsPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import StudentDashboard from "./pages/StudentDashboard";

const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const GlobalSearchPage = lazy(() => import("./pages/GlobalSearchPage"));

function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <div className="spinner-border text-primary" role="status" aria-hidden="true" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getDashboardPath(user.role)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={["student"]}>
                  <Layout title="Student Dashboard">
                    <StudentDashboard />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/instructor"
              element={
                <ProtectedRoute allowedRoles={["instructor"]}>
                  <Layout title="Instructor Dashboard">
                    <InstructorDashboard />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin-dashboard"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <Layout title="Administrator Dashboard">
                    <AdminDashboard />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/courses"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Courses">
                    <CoursesPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/courses/:courseId"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Course Details">
                    <CourseDetailPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/assignments"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Assignments">
                    <AssignmentsPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/assignments/:assignmentId"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Assignment Details">
                    <AssignmentDetailPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/announcements"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Announcements">
                    <AnnouncementsPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/notifications"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Notifications">
                    <NotificationsPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/calendar"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Academic Calendar">
                    <CalendarPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/analytics"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Academic Analytics">
                    <Suspense fallback={<div className="cc-card p-5 text-center text-secondary">Loading analytics...</div>}>
                      <AnalyticsPage />
                    </Suspense>
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/search"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Global Search">
                    <Suspense fallback={<div className="cc-card p-5 text-center text-secondary">Loading search...</div>}>
                      <GlobalSearchPage />
                    </Suspense>
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin-users"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <Layout title="Users & Approvals">
                    <AdminUsersPage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="Profile & Settings">
                    <ProfilePage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route
              path="/status"
              element={
                <ProtectedRoute allowedRoles={["student", "instructor", "admin"]}>
                  <Layout title="System Status">
                    <HomePage />
                  </Layout>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
