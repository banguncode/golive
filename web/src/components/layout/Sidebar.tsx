import { Link, usePage } from "@inertiajs/react";
import { useAuth } from "@/context/AuthContext";
import { useI18n, type MessageKey } from "@/context/I18nContext";

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
}

interface NavItem {
  labelKey: MessageKey;
  to: string;
  adminOnly?: boolean;
  badge?: string;
  icon: "grid" | "radio" | "key" | "activity" | "wifi" | "terminal" | "clock" | "music" | "users";
}

const mainNav: NavItem[] = [
  { labelKey: "nav.dashboard", to: "/", icon: "grid" },
  { labelKey: "nav.streams", to: "/streams", icon: "radio" },
  { labelKey: "nav.platforms", to: "/platforms", icon: "key", badge: "BETA" },
  { labelKey: "nav.telemetry", to: "/telemetry", icon: "activity" },
  { labelKey: "nav.signalTest", to: "/signal-test", icon: "wifi" },
  { labelKey: "nav.diagnostics", to: "/diagnostics", icon: "terminal" },
  { labelKey: "nav.history", to: "/history", icon: "clock" },
  { labelKey: "nav.bgm", to: "/bgm", icon: "music" },
  { labelKey: "nav.usersAudit", to: "/admin/users", icon: "users", adminOnly: true },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  const cls = "size-5 shrink-0";
  switch (name) {
    case "grid":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "radio":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="2" />
          <path strokeLinecap="round" d="M16.24 7.76a6 6 0 010 8.49m-8.48-.01a6 6 0 010-8.49m11.31-2.82a10 10 0 010 14.14m-14.14 0a10 10 0 010-14.14" />
        </svg>
      );
    case "key":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="7.5" cy="15.5" r="4.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M11 12l9-9m-2 2l2 2m-4-1l2 2" />
        </svg>
      );
    case "activity":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case "wifi":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.55a11 11 0 0114.08 0M8.53 16.11a6 6 0 016.95 0M12 20h.01" />
        </svg>
      );
    case "terminal":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 17l6-6-6-6m8 14h8" />
        </svg>
      );
    case "clock":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 3" />
        </svg>
      );
    case "music":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      );
    case "users":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
        </svg>
      );
  }
}

export function Sidebar({ open, collapsed, onClose }: SidebarProps) {
  const { url } = usePage();
  const pathname = url.split("?")[0];
  const { user } = useAuth();
  const { t } = useI18n();

  const isActive = (to: string) => {
    if (to === "/") return pathname === "/";
    return pathname === to || pathname.startsWith(to + "/");
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-99 bg-gray-900/50 backdrop-blur-xs xl:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        aria-label="Sidebar navigation"
        className={`sidebar fixed top-0 left-0 z-9999 flex h-screen flex-col border-r border-gray-200 bg-white px-5 transition-all duration-300 xl:static xl:translate-x-0 dark:border-gray-800 dark:bg-black ${
          open ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-72.5 xl:w-22.5" : "w-72.5"}`}
      >
        <div className={`sidebar-header flex items-center gap-2 py-7 ${collapsed ? "xl:justify-center" : "justify-between"}`}>
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5">
            <img className="size-8 shrink-0" src="/images/logo/logo-icon.svg" alt="GoLive" />
            <span className={`text-xl font-bold tracking-tight text-gray-900 dark:text-white ${collapsed ? "xl:hidden" : ""}`}>
              GoLive
            </span>
          </Link>
        </div>

        <div className="no-scrollbar flex flex-1 flex-col overflow-y-auto duration-300 ease-linear">
          <nav aria-label="Main navigation">
            <div className="mb-6">
              <h3
                className={`mb-3 text-xs leading-5 font-medium text-gray-400 uppercase ${
                  collapsed ? "xl:text-center" : ""
                }`}
              >
                {collapsed ? <span className="hidden xl:inline">...</span> : null}
                <span className={collapsed ? "xl:hidden" : ""}>{t("nav.broadcast")}</span>
              </h3>
              <ul className="flex flex-col gap-1">
                {mainNav.map((item) => {
                  if (item.adminOnly && user?.role !== "admin") return null;
                  return (
                    <li key={item.to}>
                      <Link
                        href={item.to}
                        onClick={onClose}
                        className={`menu-item ${isActive(item.to) ? "menu-item-active" : "menu-item-inactive"} ${
                          collapsed ? "xl:justify-center" : ""
                        }`}
                      >
                        <NavIcon name={item.icon} />
                        <span className={`menu-item-text ${collapsed ? "xl:hidden" : ""}`}>{t(item.labelKey)}</span>
                        {item.badge && (
                          <span
                            className={`ml-auto rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-brand-600 uppercase dark:bg-brand-500/15 dark:text-brand-300 ${
                              collapsed ? "xl:hidden" : ""
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </nav>
        </div>

        {!collapsed && (
          <div className="mb-4 rounded-2xl bg-gray-50 px-4 py-4 text-center dark:bg-white/[0.03]">
            <h4 className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">{t("nav.engineTitle")}</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t("nav.engineDesc")}</p>
          </div>
        )}
      </aside>
    </>
  );
}
