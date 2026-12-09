import { StrictMode, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createInertiaApp } from "@inertiajs/react";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import "@fontsource/outfit/700.css";
import "./index.css";

import { ThemeProvider } from "@/context/ThemeContext";
import { I18nProvider } from "@/context/I18nContext";
import { AuthProvider, type SharedAuthProps } from "@/context/AuthContext";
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

type InertiaPageComponent = ComponentType & {
  layout?: (page: ReactNode) => ReactNode;
};

const withAppLayout = (Comp: ComponentType): InertiaPageComponent => {
  const Wrapped: InertiaPageComponent = () => <Comp />;
  Wrapped.layout = (page: ReactNode) => <AppLayout>{page}</AppLayout>;
  return Wrapped;
};

const pages: Record<string, InertiaPageComponent> = {
  "Auth/SignIn": SignInPage,
  "Auth/Setup": SetupPage,
  Dashboard: withAppLayout(DashboardPage),
  Streams: withAppLayout(StreamsPage),
  Platforms: withAppLayout(PlatformsPage),
  Telemetry: withAppLayout(TelemetryPage),
  SignalTest: withAppLayout(SignalTestPage),
  Diagnostics: withAppLayout(LogsDiagnosticsPage),
  History: withAppLayout(HistoryPage),
  Bgm: withAppLayout(BgmLibraryPage),
  Profile: withAppLayout(ProfileSettingsPage),
  "Admin/Users": withAppLayout(AdminUsersPage),
  NotFound: withAppLayout(NotFoundPage),
};

void createInertiaApp({
  id: "app",
  resolve: (name) => pages[name] ?? pages.NotFound,
  setup({ el, App, props }) {
    const initialProps = (props.initialPage?.props ?? {}) as SharedAuthProps;
    createRoot(el).render(
      <StrictMode>
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider initial={initialProps}>
              <EventsProvider>
                <App {...props} />
              </EventsProvider>
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </StrictMode>,
    );
  },
  progress: {
    color: "#465FFF",
  },
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ignore registration failures on unsupported or restricted contexts.
    });
  });
}
