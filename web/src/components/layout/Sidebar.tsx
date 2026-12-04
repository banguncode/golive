import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
}

interface NavItem {
  label: string;
  to?: string;
  adminOnly?: boolean;
  icon: "grid" | "radio" | "activity" | "tv" | "wifi" | "terminal" | "clock" | "music" | "users" | "user" | "calendar" | "list" | "table" | "page" | "chart" | "box";
  children?: { label: string; to: string }[];
}

const mainNav: NavItem[] = [
  { label: "Dashboard", to: "/", icon: "grid" },
  { label: "Streams", to: "/streams", icon: "radio" },
  { label: "Encoder Telemetry", to: "/telemetry", icon: "activity" },
  { label: "Loopback Monitor", to: "/loopback", icon: "tv" },
  { label: "Signal Test", to: "/signal-test", icon: "wifi" },
  { label: "Logs & Diagnostics", to: "/diagnostics", icon: "terminal" },
  { label: "History", to: "/history", icon: "clock" },
  { label: "BGM Library", to: "/bgm", icon: "music" },
  { label: "Users & Audit", to: "/admin/users", icon: "users", adminOnly: true },
  { label: "Profile", to: "/profile", icon: "user" },
];

const templateNav: NavItem[] = [
  { label: "Calendar", to: "/ui/calendar", icon: "calendar" },
  { label: "Form Elements", to: "/ui/forms", icon: "list" },
  { label: "Basic Tables", to: "/ui/tables", icon: "table" },
  {
    label: "Charts",
    icon: "chart",
    children: [
      { label: "Line Chart", to: "/ui/charts/line" },
      { label: "Bar Chart", to: "/ui/charts/bar" },
    ],
  },
  {
    label: "UI Elements",
    icon: "box",
    children: [
      { label: "Alerts", to: "/ui/elements/alerts" },
      { label: "Avatars", to: "/ui/elements/avatars" },
      { label: "Badges", to: "/ui/elements/badges" },
      { label: "Buttons", to: "/ui/elements/buttons" },
      { label: "Images", to: "/ui/elements/images" },
      { label: "Videos", to: "/ui/elements/videos" },
    ],
  },
  {
    label: "Pages",
    icon: "page",
    children: [
      { label: "Blank Page", to: "/ui/blank" },
      { label: "404 Error", to: "/ui/404" },
    ],
  },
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
    case "activity":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case "tv":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path strokeLinecap="round" d="M8 21h8m-4-2v2" />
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
    case "user":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="8" r="4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 21a8 8 0 10-16 0" />
        </svg>
      );
    case "calendar":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "list":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
      );
    case "table":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18" />
        </svg>
      );
    case "chart":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M18 20V10M12 20V4M6 20v-6" />
        </svg>
      );
    case "box":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
        </svg>
      );
    case "page":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6" />
        </svg>
      );
  }
}

export function Sidebar({ open, collapsed, onClose }: SidebarProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const isActive = (to?: string) => {
    if (!to) return false;
    if (to === "/") return pathname === "/";
    return pathname === to || pathname.startsWith(to + "/");
  };

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="mb-6">
      <h3
        className={`mb-3 text-xs leading-5 font-medium text-gray-400 uppercase ${
          collapsed ? "xl:text-center" : ""
        }`}
      >
        {collapsed ? <span className="hidden xl:inline">...</span> : null}
        <span className={collapsed ? "xl:hidden" : ""}>{title}</span>
      </h3>
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          if (item.adminOnly && user?.role !== "admin") return null;
          if (item.children) {
            const childActive = item.children.some((c) => isActive(c.to));
            const expanded = openGroup === item.label || childActive;
            return (
              <li key={item.label}>
                <button
                  type="button"
                  onClick={() => setOpenGroup(expanded ? null : item.label)}
                  className={`menu-item w-full ${
                    childActive ? "menu-item-active" : "menu-item-inactive"
                  } ${collapsed ? "xl:justify-center" : ""}`}
                >
                  <NavIcon name={item.icon} />
                  <span className={`menu-item-text ${collapsed ? "xl:hidden" : ""}`}>{item.label}</span>
                  <svg
                    className={`ms-auto size-4 transition-transform ${expanded ? "rotate-180" : ""} ${
                      collapsed ? "xl:hidden" : ""
                    }`}
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 7.5L10 12.5L15 7.5" />
                  </svg>
                </button>
                {expanded && (
                  <ul className={`mt-1.5 flex flex-col gap-1 ps-9 ${collapsed ? "xl:hidden" : ""}`}>
                    {item.children.map((child) => (
                      <li key={child.to}>
                        <Link
                          to={child.to}
                          onClick={onClose}
                          className={`menu-dropdown-item ${
                            isActive(child.to) ? "menu-dropdown-item-active" : "menu-dropdown-item-inactive"
                          }`}
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          }

          return (
            <li key={item.label}>
              <Link
                to={item.to!}
                onClick={onClose}
                className={`menu-item ${isActive(item.to) ? "menu-item-active" : "menu-item-inactive"} ${
                  collapsed ? "xl:justify-center" : ""
                }`}
              >
                <NavIcon name={item.icon} />
                <span className={`menu-item-text ${collapsed ? "xl:hidden" : ""}`}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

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
          <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
            <img className="size-8 shrink-0" src="/images/logo/logo-icon.svg" alt="GoLive" />
            <span className={`text-xl font-bold tracking-tight text-gray-900 dark:text-white ${collapsed ? "xl:hidden" : ""}`}>
              GoLive
            </span>
          </Link>
        </div>

        <div className="no-scrollbar flex flex-1 flex-col overflow-y-auto duration-300 ease-linear">
          <nav aria-label="Main navigation">
            {renderGroup("Broadcast", mainNav)}
            {renderGroup("TailAdmin UI", templateNav)}
          </nav>
        </div>

        {!collapsed && (
          <div className="mb-4 rounded-2xl bg-gray-50 px-4 py-4 text-center dark:bg-white/[0.03]">
            <h4 className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">GoLive Relay Engine</h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              HLS, HTTP-FLV, RTMP, and SRT multi-destination relay with local loopback monitor.
            </p>
          </div>
        )}
      </aside>
    </>
  );
}
