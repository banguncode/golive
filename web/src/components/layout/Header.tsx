import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useEvents } from "@/context/EventsContext";
import { useI18n } from "@/context/I18nContext";
import { useTheme } from "@/context/ThemeContext";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";

interface HeaderProps {
  onToggleSidebar: () => void;
}

export function Header({ onToggleSidebar }: HeaderProps) {
  const { user, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const { lang, setLang, t } = useI18n();
  const { connected, recentLogs, clearRecentLogs } = useEvents();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    if (q.includes("stream")) navigate("/streams");
    else if (q.includes("tel")) navigate("/telemetry");
    else if (q.includes("loop") || q.includes("hls") || q.includes("sig") || q.includes("probe")) navigate("/signal-test");
    else if (q.includes("log") || q.includes("diag")) navigate("/diagnostics");
    else if (q.includes("hist")) navigate("/history");
    else if (q.includes("bgm") || q.includes("audio")) navigate("/bgm");
    else if (q.includes("prof") || q.includes("set")) navigate("/profile");
    else navigate(`/streams?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-50 flex w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex grow items-center justify-between px-4 py-3 xl:px-6 xl:py-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Toggle Sidebar"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-gray-300 bg-transparent text-gray-500 shadow-theme-xs transition hover:bg-gray-50 hover:text-gray-800 lg:size-11 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-white"
          >
            <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M0.583252 1C0.583252 0.585788 0.919038 0.25 1.33325 0.25H14.6666C15.0808 0.25 15.4166 0.585786 15.4166 1C15.4166 1.41421 15.0808 1.75 14.6666 1.75H1.33325C0.919038 1.75 0.583252 1.41422 0.583252 1ZM0.583252 11C0.583252 10.5858 0.919038 10.25 1.33325 10.25H14.6666C15.0808 10.25 15.4166 10.5858 15.4166 11C15.4166 11.4142 15.0808 11.75 14.6666 11.75H1.33325C0.919038 11.75 0.583252 11.4142 0.583252 11ZM1.33325 5.25C0.919038 5.25 0.583252 5.58579 0.583252 6C0.583252 6.41421 0.919038 6.75 1.33325 6.75H7.99992C8.41413 6.75 8.74992 6.41421 8.74992 6C8.74992 5.58579 8.41413 5.25 7.99992 5.25H1.33325Z"
                fill="currentColor"
              />
            </svg>
          </button>

          <form onSubmit={handleSearch} className="hidden lg:block">
            <div className="relative flex h-11 w-80 items-center rounded-[10px] border border-gray-200 bg-transparent shadow-theme-xs focus-within:border-brand-300 focus-within:ring-3 focus-within:ring-brand-500/20 xl:w-107.5 dark:border-gray-800 dark:bg-white/[0.03]">
              <span className="ps-3.5 text-gray-500 dark:text-gray-400">
                <svg className="size-5" viewBox="0 0 20 20" fill="none">
                  <path
                    d="M14.382 14.383l3.325 3.326m-1.249-8.334a7.082 7.082 0 01-7.083 7.081 7.082 7.082 0 110-14.163 7.082 7.082 0 017.083 7.082z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("header.searchPlaceholder")}
                className="h-full flex-1 border-0 bg-transparent px-2.5 text-sm text-gray-800 placeholder:text-gray-400 focus:ring-0 focus:outline-hidden dark:text-white/90 dark:placeholder:text-white/30"
              />
              <span className="me-3 rounded-lg border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                Ctrl K
              </span>
            </div>
          </form>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Badge color={connected ? "success" : "gray"} size="sm" className="hidden sm:inline-flex">
            {connected ? t("header.sseLive") : t("header.sseOffline")}
          </Badge>

          <div className="inline-flex h-10 items-center rounded-full border border-gray-200 bg-gray-50 p-1 lg:h-11 dark:border-gray-800 dark:bg-gray-900">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                lang === "en"
                  ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("id")}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                lang === "id"
                  ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white"
                  : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              ID
            </button>
          </div>

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            className="flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 lg:size-11 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            {darkMode ? (
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="4" />
                <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
              </svg>
            ) : (
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setUserOpen(false);
              }}
              aria-label="Notifications"
              className="relative flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 lg:size-11 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
            >
              {recentLogs.length > 0 && (
                <span className="absolute top-1 right-1 size-2 rounded-full bg-orange-400" />
              )}
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
              </svg>
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-3 w-80 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg sm:w-96 dark:border-gray-800 dark:bg-gray-dark">
                <div className="mb-2 flex items-center justify-between border-b border-gray-100 pb-2 dark:border-gray-800">
                  <span className="text-sm font-semibold text-gray-800 dark:text-white">{t("header.liveEvents")}</span>
                  <button type="button" onClick={clearRecentLogs} className="text-xs text-brand-500 hover:underline">
                    {t("header.clear")}
                  </button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {recentLogs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-gray-500 dark:text-gray-400">{t("header.noEvents")}</p>
                  ) : (
                    recentLogs.slice(0, 10).map((item, idx) => (
                      <div key={idx} className="rounded-lg bg-gray-50 p-2.5 text-xs dark:bg-white/[0.03]">
                        <div className="mb-0.5 flex items-center justify-between">
                          <span className="font-semibold uppercase text-gray-700 dark:text-gray-200">{item.source}</span>
                          <span className="text-gray-400">{new Date(item.ts).toLocaleTimeString()}</span>
                        </div>
                        <p className="truncate text-gray-600 dark:text-gray-300">{item.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <Link
                  to="/diagnostics"
                  onClick={() => setNotifOpen(false)}
                  className="mt-2 block rounded-lg border border-gray-200 py-2 text-center text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-white/[0.04]"
                >
                  {t("header.openLogs")}
                </Link>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setUserOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300"
            >
              <Avatar src={user?.avatarUrl} alt={user?.username || "User"} size="medium" />
              <span className="hidden text-sm font-medium sm:inline">{user?.username}</span>
              <svg className={`size-4 transition-transform ${userOpen ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 7.5L10 12.5L15 7.5" />
              </svg>
            </button>

            {userOpen && (
              <div className="absolute right-0 mt-3 w-52 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark">
                <div className="border-b border-gray-100 px-2 pb-2.5 dark:border-gray-800">
                  <p className="text-sm font-semibold text-gray-800 dark:text-white">{user?.username}</p>
                  <p className="text-xs text-gray-500 capitalize dark:text-gray-400">
                    {user?.role} {t("header.account")}
                  </p>
                </div>
                <div className="mt-2 flex flex-col gap-1">
                  <Link
                    to="/profile"
                    onClick={() => setUserOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    {t("nav.profile")}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setUserOpen(false);
                      void logout();
                    }}
                    className="rounded-lg px-3 py-2 text-left text-sm text-error-600 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                  >
                    {t("nav.signOut")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
