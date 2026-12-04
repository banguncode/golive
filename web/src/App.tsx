import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { EventsProvider } from "@/context/EventsContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { SignInPage } from "@/pages/auth/SignInPage";
import { SetupPage } from "@/pages/auth/SetupPage";
import { DashboardPage } from "@/pages/golive/DashboardPage";
import { StreamsPage } from "@/pages/golive/StreamsPage";
import { TelemetryPage } from "@/pages/golive/TelemetryPage";
import { LoopbackPage } from "@/pages/golive/LoopbackPage";
import { SignalTestPage } from "@/pages/golive/SignalTestPage";
import { LogsDiagnosticsPage } from "@/pages/golive/LogsDiagnosticsPage";
import { HistoryPage } from "@/pages/golive/HistoryPage";
import { BgmLibraryPage } from "@/pages/golive/BgmLibraryPage";
import { ProfileSettingsPage } from "@/pages/golive/ProfileSettingsPage";
import { AdminUsersPage } from "@/pages/golive/AdminUsersPage";
import { CalendarPage } from "@/pages/tailadmin/CalendarPage";
import { FormElementsPage } from "@/pages/tailadmin/FormElementsPage";
import { BasicTablesPage } from "@/pages/tailadmin/BasicTablesPage";
import { BarChartPage, LineChartPage } from "@/pages/tailadmin/ChartsPage";
import {
  AlertsPage,
  AvatarsPage,
  BadgesPage,
  ButtonsPage,
  ImagesPage,
  VideosPage,
} from "@/pages/tailadmin/UiElementsPages";
import { BlankPage } from "@/pages/tailadmin/BlankPage";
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
        <Route path="/telemetry" element={<TelemetryPage />} />
        <Route path="/loopback" element={<LoopbackPage />} />
        <Route path="/signal-test" element={<SignalTestPage />} />
        <Route path="/diagnostics" element={<LogsDiagnosticsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/bgm" element={<BgmLibraryPage />} />
        <Route path="/profile" element={<ProfileSettingsPage />} />
        {user.role === "admin" && <Route path="/admin/users" element={<AdminUsersPage />} />}

        <Route path="/ui/calendar" element={<CalendarPage />} />
        <Route path="/ui/forms" element={<FormElementsPage />} />
        <Route path="/ui/tables" element={<BasicTablesPage />} />
        <Route path="/ui/charts/line" element={<LineChartPage />} />
        <Route path="/ui/charts/bar" element={<BarChartPage />} />
        <Route path="/ui/elements/alerts" element={<AlertsPage />} />
        <Route path="/ui/elements/avatars" element={<AvatarsPage />} />
        <Route path="/ui/elements/badges" element={<BadgesPage />} />
        <Route path="/ui/elements/buttons" element={<ButtonsPage />} />
        <Route path="/ui/elements/images" element={<ImagesPage />} />
        <Route path="/ui/elements/videos" element={<VideosPage />} />
        <Route path="/ui/blank" element={<BlankPage />} />
        <Route path="/ui/404" element={<NotFoundPage />} />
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
      <AuthProvider>
        <EventsProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </EventsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
