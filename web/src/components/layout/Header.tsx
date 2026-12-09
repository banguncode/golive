import { useEffect, useRef, useState } from "react";
import { Link, router } from "@inertiajs/react";
import { useAuth } from "@/context/AuthContext";
import { useEvents } from "@/context/EventsContext";
import { useI18n, type Lang } from "@/context/I18nContext";
import { useTheme } from "@/context/ThemeContext";
import { Badge } from "@/components/ui/Badge";

interface HeaderProps {
  onToggleSidebar: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const languages: { code: Lang; name: string; flag: string }[] = [
  { code: "en", name: "English", flag: "/images/flag/flag-us.svg" },
  { code: "id", name: "Bahasa Indonesia", flag: "/images/flag/flag-id.svg" },
];

export function Header({ onToggleSidebar }: HeaderProps) {
  const { user, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const { lang, setLang, t } = useI18n();
  const { connected, notifications, unreadCount, markAllRead, clearNotifications } = useEvents();

  const [openMenu, setOpenMenu] = useState<"notif" | "user" | null>(null);
  const [langSubOpen, setLangSubOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        setOpenMenu(null);
        setLangSubOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (rightRef.current && !rightRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setLangSubOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    if (q.includes("stream")) router.visit("/streams");
    else if (q.includes("plat") || q.includes("chan") || q.includes("tiktok") || q.includes("shopee")) router.visit("/platforms");
    else if (q.includes("tel")) router.visit("/telemetry");
    else if (q.includes("loop") || q.includes("hls") || q.includes("sig") || q.includes("probe")) router.visit("/signal-test");
    else if (q.includes("log") || q.includes("diag")) router.visit("/diagnostics");
    else if (q.includes("hist")) router.visit("/history");
    else if (q.includes("bgm") || q.includes("audio")) router.visit("/bgm");
    else if (q.includes("prof") || q.includes("set")) router.visit("/profile");
    else router.visit(`/streams?q=${encodeURIComponent(query.trim())}`);
  };

  const activeLang = languages.find((l) => l.code === lang) ?? languages[0];
  const avatarSrc = user?.avatarUrl || "/images/user/owner.png";

  return (
    <header className="sticky top-0 z-50 flex w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex grow items-center justify-between px-4 py-3 xl:px-6 xl:py-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Toggle Sidebar"
            className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-gray-300 bg-transparent text-gray-500 shadow-theme-xs transition-all select-none hover:bg-gray-50 hover:text-gray-800 focus-visible:ring-3 focus-visible:ring-gray-300/50 focus-visible:outline-hidden active:translate-y-px lg:size-11 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-white"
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
            <div className="relative flex h-11 w-80 items-center rounded-[10px] border border-gray-200 bg-transparent shadow-theme-xs focus-within:border-brand-300 focus-within:ring-3 focus-within:ring-brand-500/20 xl:w-107.5 dark:border-gray-800 dark:bg-white/[0.03] dark:focus-within:border-brand-500/40">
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
              <span className="me-3 inline-flex h-5.5 items-center rounded-lg border border-gray-200 bg-gray-50 px-1.75 text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
                Ctrl K
              </span>
            </div>
          </form>
        </div>

        <div ref={rightRef} className="flex items-center gap-2.5 sm:gap-3">
          <Badge color={connected ? "success" : "gray"} size="sm" className="hidden md:inline-flex">
            {connected ? t("header.sseLive") : t("header.sseOffline")}
          </Badge>

          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallApp}
              aria-label="Install GoLive app"
              title="Install GoLive app"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] border border-brand-200 bg-brand-50 px-3 text-xs font-medium text-brand-700 shadow-theme-xs transition-all hover:bg-brand-100 lg:h-11 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="hidden sm:inline">Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle theme"
            className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-gray-300 bg-transparent text-gray-700 shadow-theme-xs transition-all select-none hover:bg-gray-50 hover:text-gray-800 focus-visible:ring-3 focus-visible:ring-gray-300/50 focus-visible:outline-hidden active:translate-y-px lg:size-11 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700/50 dark:hover:text-white"
          >
            {darkMode ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M12 2v2m0 16v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M2 12h2m16 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path
                  d="M6.247 6.668a6.668 6.668 0 0011.207 4.885A7.708 7.708 0 118.03 2.129a6.645 6.645 0 00-1.783 4.54z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOpenMenu((m) => {
                  const next = m === "notif" ? null : "notif";
                  if (next === "notif") markAllRead();
                  return next;
                });
                setLangSubOpen(false);
              }}
              aria-label="Notifications"
              className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-gray-300 bg-transparent text-gray-700 shadow-theme-xs transition-all select-none hover:bg-gray-50 hover:text-gray-800 focus-visible:ring-3 focus-visible:ring-gray-300/50 focus-visible:outline-hidden active:translate-y-px lg:size-11 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700/50 dark:hover:text-white"
            >
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 size-2 rounded-full bg-orange-400" />
              )}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"
                />
              </svg>
            </button>

            {openMenu === "notif" && (
              <div className="absolute right-0 mt-2.5 w-80 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg sm:w-96 dark:border-gray-800 dark:bg-[#1E2635]">
                <div className="mb-2 flex items-center justify-between border-b border-gray-100 pb-2 dark:border-gray-700">
                  <span className="text-sm font-semibold text-gray-800 dark:text-white">{t("header.liveEvents")}</span>
                  <button type="button" onClick={clearNotifications} className="text-xs text-brand-500 hover:underline">
                    {t("header.clear")}
                  </button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-gray-500 dark:text-gray-400">{t("header.noEvents")}</p>
                  ) : (
                    notifications.slice(0, 15).map((item) => (
                      <div key={item.id} className="rounded-lg bg-gray-50 p-2.5 text-xs dark:bg-white/[0.04]">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <Badge
                            color={item.level === "error" ? "error" : item.level === "warn" ? "warning" : "success"}
                            size="sm"
                          >
                            {item.title}
                          </Badge>
                          <span className="text-gray-400">{new Date(item.ts).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-gray-600 dark:text-gray-300">{item.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <Link
                  href="/diagnostics"
                  onClick={() => setOpenMenu(null)}
                  className="mt-2 block rounded-lg border border-gray-200 py-2 text-center text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/[0.04]"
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
                setOpenMenu((m) => (m === "user" ? null : "user"));
                setLangSubOpen(false);
              }}
              aria-haspopup="menu"
              aria-expanded={openMenu === "user"}
              aria-label="User menu"
              className="flex items-center text-gray-700 dark:text-gray-400"
            >
              <span className="me-2.5 size-10 overflow-hidden rounded-lg lg:size-11">
                <img src={avatarSrc} alt={user?.username || "User"} className="size-full object-cover" />
              </span>
              <span className="me-1 hidden text-sm font-medium sm:block">{user?.username}</span>
              <svg
                className={`size-5 text-gray-500 transition-transform duration-200 dark:text-gray-400 ${
                  openMenu === "user" ? "rotate-180" : ""
                }`}
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  d="M4.792 7.396L10 12.604l5.208-5.208"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {openMenu === "user" && (
              <div
                role="menu"
                className="absolute right-0 mt-2.5 flex w-65 flex-col gap-1 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-[#1E2635]"
              >
                <div className="px-3 py-2">
                  <span className="block text-sm font-medium text-gray-700 dark:text-gray-200">{user?.username}</span>
                  <span className="mt-0.5 block text-xs text-gray-500 capitalize dark:text-gray-400">
                    {user?.role} {t("header.account")}
                  </span>
                </div>

                <div className="-mx-3 my-1.5 h-px bg-gray-100 dark:bg-gray-700" />

                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    setLangSubOpen(false);
                  }}
                  className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-700 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-gray-200"
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="size-6 text-gray-500 group-hover:text-gray-700 dark:text-gray-400 dark:group-hover:text-gray-300"
                  >
                    <path
                      d="M17.775 19.107v-.261a4.5 4.5 0 00-4.5-4.5h-2.55a4.5 4.5 0 00-4.5 4.5v.261M21.25 12a9.25 9.25 0 11-18.5 0 9.25 9.25 0 0118.5 0zm-6.483-2.732a2.768 2.768 0 11-5.536 0 2.768 2.768 0 015.536 0z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{t("nav.profile")}</span>
                </Link>

                <div
                  className="relative"
                  onMouseEnter={() => setLangSubOpen(true)}
                  onMouseLeave={() => setLangSubOpen(false)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={langSubOpen}
                    onClick={() => setLangSubOpen((v) => !v)}
                    className={`group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-700 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-gray-200 ${
                      langSubOpen ? "bg-gray-100 dark:bg-white/5" : ""
                    }`}
                  >
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="size-6 text-gray-500 group-hover:text-gray-700 dark:text-gray-400 dark:group-hover:text-gray-300"
                    >
                      <path
                        d="M12.001 2.75a9.25 9.25 0 019.25 9.25A9.25 9.25 0 0112 21.25m0-18.5A9.25 9.25 0 002.751 12a9.25 9.25 0 009.25 9.25m0-18.5c2.209 0 4 4.141 4 9.25 0 5.107-1.791 9.25-4 9.25m0-18.5c-2.209 0-3.999 4.141-3.999 9.25 0 5.107 1.79 9.25 3.999 9.25M3.246 9h17.508M3.246 15h17.508"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{t("header.language")}</span>
                    <span className="ms-auto inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-white/[0.03] dark:text-gray-300">
                      <span className="uppercase">{activeLang.code}</span>
                      <img
                        src={activeLang.flag}
                        alt={activeLang.name}
                        className="size-3.5 shrink-0 overflow-hidden rounded-full object-cover"
                      />
                    </span>
                  </button>

                  {langSubOpen && (
                    <div
                      role="menu"
                      className="top-0 right-full z-50 mt-1 flex w-full flex-col gap-1 rounded-2xl border border-gray-200 bg-white p-2 shadow-theme-lg sm:absolute sm:mt-0 sm:me-2 sm:w-56 dark:border-gray-800 dark:bg-[#1E2635]"
                    >
                      {languages.map((item) => {
                        const active = item.code === lang;
                        return (
                          <button
                            key={item.code}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setLang(item.code);
                              setLangSubOpen(false);
                              setOpenMenu(null);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium transition-colors duration-150 ${
                              active
                                ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
                                : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={`size-1.5 shrink-0 rounded-full transition-opacity ${
                                  active ? "bg-brand-500 opacity-100 dark:bg-brand-400" : "opacity-0"
                                }`}
                              />
                              <img
                                src={item.flag}
                                alt={item.name}
                                className="size-5 shrink-0 overflow-hidden rounded-full object-cover"
                              />
                              <span className="truncate">{item.name}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="-mx-3 my-1.5 h-px bg-gray-100 dark:bg-gray-700" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    setLangSubOpen(false);
                    void logout();
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-500 transition-colors duration-200 hover:bg-red-50 hover:text-red-600 focus:bg-red-50 focus:text-red-600 dark:text-red-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="size-5 text-red-500 dark:text-red-400">
                    <path
                      d="M4 12h7.75M8 8l-3.998 4 3.997 4M9.75 4.996V4.25a1.5 1.5 0 011.5-1.5h6a1.5 1.5 0 011.5 1.5v15.5a1.5 1.5 0 01-1.5 1.5h-6a1.5 1.5 0 01-1.5-1.5V19"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{t("nav.signOut")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
