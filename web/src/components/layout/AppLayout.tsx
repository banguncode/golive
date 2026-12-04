import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const handleToggle = () => {
    if (window.innerWidth < 1280) {
      setMobileOpen((v) => !v);
    } else {
      setCollapsed((v) => !v);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-gray-900">
      <Sidebar open={mobileOpen} collapsed={collapsed} onClose={() => setMobileOpen(false)} />
      <div className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <Header onToggleSidebar={handleToggle} />
        <main id="main-content" className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 pb-16 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
