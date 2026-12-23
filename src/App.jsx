import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, ProtectedRoute } from "@/auth/AuthContext";
import SiteLayout from "@/layouts/SiteLayout";
import PortalLayout from "@/layouts/PortalLayout";
import HomePage from "@/pages/HomePage";
import AboutPage from "@/pages/AboutPage";
import AcademicsPage from "@/pages/AcademicsPage";
import AdmissionsPage from "@/pages/AdmissionsPage";
import StudentLifePage from "@/pages/StudentLifePage";
import NewsPage from "@/pages/NewsPage";
import ArticlePage from "@/pages/ArticlePage";
import ContactPage from "@/pages/ContactPage";
import NotFoundPage from "@/pages/NotFoundPage";
import ParentLoginPage from "@/pages/portal/ParentLoginPage";
import TeacherLoginPage from "@/pages/portal/TeacherLoginPage";
import AdminLoginPage from "@/pages/portal/AdminLoginPage";
import ForgotPasswordPage from "@/pages/portal/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/portal/ResetPasswordPage";
import ParentDashboardPage from "@/pages/portal/ParentDashboardPage";
import TeacherDashboardPage from "@/pages/portal/TeacherDashboardPage";
import AdminDashboardPage from "@/pages/portal/AdminDashboardPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public school website */}
          <Route element={<SiteLayout />}>
            <Route index element={<HomePage />} />
            <Route path="about" element={<AboutPage />} />
            <Route path="academics" element={<AcademicsPage />} />
            <Route path="admissions" element={<AdmissionsPage />} />
            <Route path="student-life" element={<StudentLifePage />} />
            <Route path="news" element={<NewsPage />} />
            <Route path="news/:slug" element={<ArticlePage />} />
            <Route path="contact" element={<ContactPage />} />
          </Route>

          {/* Portal sign-in, password recovery and protected dashboards */}
          <Route element={<PortalLayout />}>
            <Route path="portal/login" element={<ParentLoginPage />} />
            <Route path="teacher/login" element={<TeacherLoginPage />} />
            <Route path="admin/login" element={<AdminLoginPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route
              path="portal/dashboard"
              element={
                <ProtectedRoute role="PARENT">
                  <ParentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/dashboard"
              element={
                <ProtectedRoute role="TEACHER">
                  <TeacherDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="admin/dashboard"
              element={
                <ProtectedRoute role="ADMIN">
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="404" element={<NotFoundPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
