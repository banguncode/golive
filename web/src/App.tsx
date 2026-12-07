import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/context/ThemeContext";
import { I18nProvider } from "@/context/I18nContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { EventsProvider } from "@/context/EventsContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { SignInPage } from "@/pages/auth/SignInPage";
import { SetupPage } from "@/pages/auth/SetupPage";
import { DashboardPage } from "@/pages/golive/DashboardPage";
import { StreamsPage } from "@/pages/golive/StreamsPage";
import { PlatformsPage } from "@/pages/golive/PlatformsPage";
import { TelemetryPage } from "@/pages/golive/TelemetryPage";
import { SignalTestPage } from "@/pages/golive/SignalTestPage";
import { LogsDiagnosticsPage } from "@/pages/golive/LogsDiagnosticsPage";
import { HistoryPage } from "@/pages/golive/HistoryPage";
import { BgmLibraryPage } from "@/pages/golive/BgmLibraryPage";
import { ProfileSettingsPage } from "@/pages/golive/ProfileSettingsPage";
import { AdminUsersPage } from "@/pages/golive/AdminUsersPage";
import { NotFoundPage } from "@/pages/tailadmin/NotFoundPage";

function AppRoutes() {
  const { user, needsSetup, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-white dark:bg-gray-900">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (needsSetup) {
    return (
      <Routes>
        <Route path="/setup" element={<SetupPage />} />
        <Route path="*" element={<Navigate to="/setup" replace />} />
      </Routes>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="*" element={<Navigate to="/signin" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/streams" element={<StreamsPage />} />
        <Route path="/platforms" element={<PlatformsPage />} />
        <Route path="/telemetry" element={<TelemetryPage />} />
        <Route path="/signal-test" element={<SignalTestPage />} />
        <Route path="/loopback" element={<Navigate to="/signal-test" replace />} />
        <Route path="/diagnostics" element={<LogsDiagnosticsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/bgm" element={<BgmLibraryPage />} />
        <Route path="/profile" element={<ProfileSettingsPage />} />
        {user.role === "admin" && <Route path="/admin/users" element={<AdminUsersPage />} />}
        <Route path="/signin" element={<Navigate to="/" replace />} />
        <Route path="/setup" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <EventsProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </EventsProvider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
