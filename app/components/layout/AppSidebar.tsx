import { Link, useLocation } from "react-router";
import {
  LayoutGrid,
  Package,
  ShoppingCart,
  AlertTriangle,
  Settings,
  Activity,
  LineChart,
  X,
} from "lucide-react";

export interface AppSidebarProps {
  shop?: string;
  storeName?: string;
  activeAlertCount?: number;
  isOpen?: boolean;
  onClose?: () => void;
}

export function AppSidebar({
  shop = "",
  storeName,
  activeAlertCount = 0,
  isOpen = true,
  onClose,
}: AppSidebarProps) {
  const location = useLocation();
  const currentPath = location.pathname;

  const displayStoreName =
    storeName || (shop ? shop.replace(".myshopify.com", "") : "Urban Threads Co.");

  // Get store initials (e.g. "UT" or "AL")
  const storeInitials = displayStoreName
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "SA";

  const navItems = [
    {
      label: "Overview",
      href: "/app",
      exact: true,
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      label: "Products",
      href: "/app/products",
      exact: false,
      icon: <Package className="w-4 h-4" />,
    },
    {
      label: "Orders",
      href: "/app/orders",
      exact: false,
      icon: <ShoppingCart className="w-4 h-4" />,
    },
    {
      label: "Low Stock Alerts",
      href: "/app/low-stock",
      exact: false,
      badge: activeAlertCount,
      icon: <AlertTriangle className="w-4 h-4" />,
    },
    {
      label: "Inventory Forecast",
      href: "/app/inventory/forecast",
      exact: false,
      icon: <LineChart className="w-4 h-4" />,
    },
    {
      label: "Settings",
      href: "/app/settings",
      exact: false,
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  const isLinkActive = (href: string, exact: boolean) => {
    if (exact) {
      return currentPath === href || currentPath === `${href}/`;
    }
    return currentPath.startsWith(href);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container: w-64 when expanded, w-16 icon rail when collapsed on desktop */}
      <aside
        className={`fixed top-0 bottom-0 left-0 bg-white border-r border-gray-200/90 z-50 flex flex-col justify-between transition-all duration-200 ease-in-out ${
          isOpen
            ? "w-64 translate-x-0"
            : "w-16 -translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Top Section: Brand & Navigation */}
        <div className={`flex flex-col flex-1 ${isOpen ? "overflow-y-auto" : "overflow-visible"}`}>
          {/* Brand Header */}
          {isOpen ? (
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <Link
                to="/app"
                prefetch="intent"
                className="flex items-center gap-2.5 no-underline text-inherit group min-w-0"
              >
                {/* Electric Pulse Green Icon */}
                <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-xs group-hover:bg-emerald-800 transition-colors flex-shrink-0">
                  <Activity className="w-4 h-4 stroke-white" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold text-gray-900 tracking-tight leading-tight group-hover:text-emerald-800 transition-colors truncate">
                    StockPulse
                  </span>
                  <span className="text-[11px] text-gray-500 font-medium truncate">
                    {displayStoreName}
                  </span>
                </div>
              </Link>

              {/* Mobile close button */}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden text-gray-400 hover:text-gray-600 p-1.5 rounded-md hover:bg-gray-100 cursor-pointer"
                  aria-label="Close sidebar"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="p-3 border-b border-gray-100 flex items-center justify-center relative group/logo">
              <Link to="/app" prefetch="intent" className="no-underline text-inherit">
                <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-xs hover:bg-emerald-800 transition-colors cursor-pointer">
                  <Activity className="w-4 h-4 stroke-white" />
                </div>
              </Link>

              {/* Floating Tooltip for Logo in Closed Mode */}
              <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-xl pointer-events-none whitespace-nowrap z-50 opacity-0 group-hover/logo:opacity-100 transition-opacity duration-150">
                <div className="font-bold">StockPulse</div>
                <div className="text-[10px] text-gray-400">{displayStoreName}</div>
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
              </div>
            </div>
          )}

          {/* Navigation Items */}
          <nav
            className={`space-y-1 ${isOpen ? "p-3" : "p-2"}`}
            aria-label="Sidebar Navigation"
          >
            {navItems.map((item) => {
              const active = isLinkActive(item.href, item.exact);

              if (isOpen) {
                // Expanded View: Full Name + Badge
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    prefetch="intent"
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors no-underline ${
                      active
                        ? "bg-emerald-800 text-white font-semibold shadow-xs"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={active ? "text-white" : "text-gray-500"}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                          active ? "bg-white/20 text-white" : "bg-red-600 text-white"
                        }`}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </Link>
                );
              }

              // Collapsed View: Icon only + Floating Tooltip on Hover
              return (
                <div key={item.href} className="relative group/item flex justify-center">
                  <Link
                    to={item.href}
                    prefetch="intent"
                    aria-label={item.label}
                    className={`flex items-center justify-center w-10 h-10 rounded-lg transition-colors no-underline relative ${
                      active
                        ? "bg-emerald-800 text-white font-semibold shadow-xs"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                    }`}
                  >
                    <span
                      className={
                        active
                          ? "text-white"
                          : "text-gray-500 group-hover/item:text-gray-900"
                      }
                    >
                      {item.icon}
                    </span>

                    {/* Small dot/badge indicator for alerts in closed mode */}
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-0.5 rounded-full text-[9px] font-bold bg-red-600 text-white flex items-center justify-center border-2 border-white">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    )}
                  </Link>

                  {/* Floating Tooltip in Closed Mode */}
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-xl pointer-events-none whitespace-nowrap z-50 opacity-0 group-hover/item:opacity-100 transition-opacity duration-150 flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-red-600 text-white">
                        {item.badge}
                      </span>
                    )}
                    {/* Tooltip arrow pointing to icon */}
                    <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: Store Profile Card */}
        <div className={`border-t border-gray-100 ${isOpen ? "p-3" : "p-2 flex justify-center"}`}>
          {isOpen ? (
            <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">
              <div className="w-7 h-7 rounded-full bg-gray-100 border border-gray-200 text-gray-700 text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                {storeInitials}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-gray-900 truncate">
                  {displayStoreName}
                </span>
                <span className="text-[10px] text-gray-700 font-bold truncate">
                  Admin
                </span>
              </div>
            </div>
          ) : (
            <div className="relative group/profile flex justify-center">
              <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-200 text-gray-700 text-[11px] font-bold flex items-center justify-center hover:bg-gray-200 transition-colors cursor-pointer">
                {storeInitials}
              </div>

              {/* Floating Tooltip for Store Profile in Closed Mode */}
              <div className="absolute left-full bottom-0 ml-3 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-md shadow-xl pointer-events-none whitespace-nowrap z-50 opacity-0 group-hover/profile:opacity-100 transition-opacity duration-150">
                <div className="font-semibold">{displayStoreName}</div>
                <div className="text-[10px] text-gray-400">Admin</div>
                <div className="absolute right-full bottom-2 border-4 border-transparent border-r-gray-900" />
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
