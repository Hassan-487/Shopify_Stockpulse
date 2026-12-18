import { useState } from "react";
import { AppSidebar } from "./AppSidebar";
import { AppTopBar, type ActiveAlertPreviewItem } from "./AppTopBar";

export interface AppShellProps {
  children: React.ReactNode;
  shop?: string;
  storeName?: string;
  activeAlertCount?: number;
  recentAlerts?: ActiveAlertPreviewItem[];
}

export function AppShell({
  children,
  shop,
  storeName,
  activeAlertCount = 0,
  recentAlerts = [],
}: AppShellProps) {
  // Sidebar open by default on desktop, toggled via top bar
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-gray-900">
      {/* Dedicated Left Sidebar */}
      <AppSidebar
        shop={shop}
        storeName={storeName}
        activeAlertCount={activeAlertCount}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content Area (offset by 64px icon rail when collapsed on desktop, 256px when open) */}
      <div
        className={`flex flex-col min-h-screen transition-all duration-200 ${
          isSidebarOpen ? "lg:pl-64" : "lg:pl-16"
        }`}
      >
        {/* Top App Bar */}
        <AppTopBar
          shop={shop}
          storeName={storeName}
          activeAlertCount={activeAlertCount}
          recentAlerts={recentAlerts}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        />

        {/* Page Content Container */}
        <main className="flex-1 w-full">{children}</main>
      </div>
    </div>
  );
}
