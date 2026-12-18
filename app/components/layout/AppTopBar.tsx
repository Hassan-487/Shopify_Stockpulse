import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router";
import { PanelLeft, Store, Bell, Check } from "lucide-react";
export interface ActiveAlertPreviewItem {
  id: string;
  productTitle: string | null;
  variantTitle: string | null;
  sku: string | null;
  available: number;
  threshold: number;
  locationName: string | null;
}

export interface AppTopBarProps {
  shop?: string;
  storeName?: string;
  activeAlertCount?: number;
  recentAlerts?: ActiveAlertPreviewItem[];
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export function AppTopBar({
  shop = "",
  storeName,
  activeAlertCount = 0,
  recentAlerts = [],
  isSidebarOpen = true,
  onToggleSidebar,
}: AppTopBarProps) {
  const location = useLocation();
  const currentPath = location.pathname;

  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const popupRef = useRef<HTMLDivElement>(null);

  const displayStoreName =
    storeName || (shop ? shop.replace(".myshopify.com", "") : "Urban Threads Co.");

  // Close popup on click outside or escape key
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        popupRef.current &&
        !popupRef.current.contains(event.target as Node)
      ) {
        setIsPopupOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsPopupOpen(false);
      }
    }

    if (isPopupOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isPopupOpen]);

  // Close popup when user navigates
  useEffect(() => {
    setIsPopupOpen(false);
  }, [currentPath]);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200/80 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
      {/* Left side: Toggle button & Store dropdown breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {/* Toggle sidebar button */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
            isSidebarOpen
              ? "border-gray-200 text-gray-700 bg-gray-50 hover:bg-gray-100 hover:text-gray-900"
              : "border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-50"
          }`}
          aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          title={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        {/* Store Breadcrumb Pill */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200/80 bg-gray-50/70 text-xs font-medium text-gray-700 hover:bg-gray-100/70 transition-colors cursor-pointer truncate">
          <Store className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
          <span className="truncate">{displayStoreName} </span>
        </div>
      </div>

      {/* Right side: Search, Notification Bell with Popover, User Avatar */}
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">

        {/* Interactive Bell with Dropdown Popover */}
        <div className="relative" ref={popupRef}>
          <button
            type="button"
            onClick={() => setIsPopupOpen((prev) => !prev)}
            className={`relative inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-all cursor-pointer ${isPopupOpen
              ? "border-emerald-600 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-600/20"
              : "border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-900"
              }`}
            title={
              activeAlertCount > 0
                ? `${activeAlertCount} active low-stock alerts`
                : "No active low-stock alerts"
            }
            aria-label="View notifications popup"
            aria-expanded={isPopupOpen}
          >
            <Bell className="w-4 h-4" />
            {activeAlertCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                {activeAlertCount > 99 ? "99+" : activeAlertCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown Popover */}
          {isPopupOpen && (
            <div
              className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
              role="dialog"
              aria-label="Alerts and Notifications"
            >
              {/* Popover Header */}
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-900">
                    Alerts & Notifications
                  </span>
                  {activeAlertCount > 0 ? (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-red-100 text-red-700 border border-red-200">
                      {activeAlertCount} Active
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Healthy
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsPopupOpen(false)}
                  className="text-gray-400 hover:text-gray-600 text-xs p-1 rounded-md hover:bg-gray-100 transition-colors cursor-pointer"
                  aria-label="Close popup"
                >
                  ✕
                </button>
              </div>

              {/* Popover Content */}
              <div className="max-h-[320px] overflow-y-auto">
                {activeAlertCount > 0 ? (
                  <div>
                    {/* Notice Banner */}
                    <Link
                      to="/app/low-stock?status=ACTIVE"
                      onClick={() => setIsPopupOpen(false)}
                      className="block p-3.5 bg-red-50/70 border-b border-red-100 hover:bg-red-50 transition-colors no-underline group"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-base leading-none mt-0.5">⚠️</span>
                        <div className="flex-1">
                          <div className="text-xs font-semibold text-red-900 group-hover:text-red-950">
                            {activeAlertCount === 1
                              ? "1 Low-Stock Incident Detected"
                              : `${activeAlertCount} Low-Stock Incidents Detected`}
                          </div>
                          <div className="text-[11px] text-red-700 mt-0.5 leading-relaxed">
                            Items have fallen below threshold. Click to open the Low Stock page and restock.
                          </div>
                        </div>
                      </div>
                    </Link>

                    {/* Recent Active Alerts Preview */}
                    {recentAlerts.length > 0 && (
                      <div className="divide-y divide-gray-100">
                        {recentAlerts.map((alert) => (
                          <Link
                            key={alert.id}
                            to="/app/low-stock?status=ACTIVE"
                            onClick={() => setIsPopupOpen(false)}
                            className="block px-4 py-2.5 hover:bg-gray-50 transition-colors no-underline group"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-gray-900 group-hover:text-emerald-700 truncate">
                                {alert.productTitle || "Low-Stock Item"}
                              </span>
                              <span className="text-[11px] font-bold text-red-600 flex-shrink-0">
                                {alert.available} remaining
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-gray-500 mt-0.5 truncate">
                              {alert.variantTitle &&
                                alert.variantTitle !== "Default Title" && (
                                  <span>{alert.variantTitle}</span>
                                )}
                              {alert.sku && <span>SKU: {alert.sku}</span>}
                              {alert.locationName && (
                                <span>• {alert.locationName}</span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Healthy State */
                  <div className="p-6 text-center">
                    <div className="w-10 h-10 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">
                      <Check className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-semibold text-gray-900">
                      No active stock alerts
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 max-w-[220px] mx-auto leading-relaxed">
                      All inventory levels are healthy and above threshold limits across all locations.
                    </p>
                  </div>
                )}
              </div>

              {/* Popover Footer Action */}
              <div className="p-2.5 bg-gray-50 border-t border-gray-100">
                <Link
                  to="/app/low-stock"
                  onClick={() => setIsPopupOpen(false)}
                  className="w-full text-center py-2 px-3 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors shadow-xs no-underline block"
                >
                  {activeAlertCount > 0
                    ? "Go to Low Stock Page →"
                    : "View Alert History →"}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
