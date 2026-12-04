import type { ReactNode } from "react";
import { useTheme } from "@/context/ThemeContext";
import { useI18n } from "@/context/I18nContext";

export function AuthLayout({ children }: { children: ReactNode }) {
  const { darkMode, toggleDarkMode } = useTheme();
  const { lang, setLang, t } = useI18n();
  return (
    <div className="relative z-1 bg-white p-6 sm:p-0 dark:bg-gray-900">
      <div className="relative flex min-h-screen w-full flex-col justify-center lg:flex-row">
        <div className="flex w-full flex-1 flex-col lg:w-1/2">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
        </div>

        <div className="relative hidden w-full items-center bg-brand-950 lg:grid lg:w-1/2 dark:bg-white/5">
          <img
            src="/images/shape/grid-01.svg"
            alt=""
            className="pointer-events-none absolute top-0 right-0 w-full max-w-[450px] opacity-40"
          />
          <img
            src="/images/shape/grid-01.svg"
            alt=""
            className="pointer-events-none absolute bottom-0 left-0 w-full max-w-[450px] rotate-180 opacity-40"
          />
          <div className="relative z-1 mx-auto flex max-w-sm flex-col items-center px-6 text-center">
            <div className="mb-4 flex items-center gap-3">
              <img src="/images/logo/logo-icon.svg" alt="GoLive" className="size-10" />
              <span className="text-3xl font-bold text-white">GoLive</span>
            </div>
            <p className="text-sm leading-relaxed text-gray-300">{t("auth.heroDesc")}</p>
          </div>
        </div>

        <div className="fixed right-6 bottom-6 z-50 flex items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white p-1 shadow-theme-lg dark:border-gray-700 dark:bg-gray-800">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                lang === "en" ? "bg-brand-500 text-white" : "text-gray-600 dark:text-gray-300"
              }`}
            >
              <img src="/images/flag/flag-us.svg" alt="EN" className="size-3.5 rounded-full object-cover" />
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("id")}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                lang === "id" ? "bg-brand-500 text-white" : "text-gray-600 dark:text-gray-300"
              }`}
            >
              <img src="/images/flag/flag-id.svg" alt="ID" className="size-3.5 rounded-full object-cover" />
              ID
            </button>
          </div>

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            className="inline-flex size-11 items-center justify-center rounded-full bg-brand-500 text-white shadow-theme-lg transition hover:bg-brand-600"
          >
            {darkMode ? (
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="4" />
                <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
              </svg>
            ) : (
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
