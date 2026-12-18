import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useNavigation, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getDashboardData,
  type DashboardData,
} from "../services/shopify/dashboard.server";
import { PageContainer } from "../components/layout/PageContainer";
import { ErrorState } from "../components/ui";
import { Package, ShoppingCart, Check } from "lucide-react";
import { SalesByChannelSection } from "../components/dashboard/SalesByChannelSection";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const dashboardData = await getDashboardData(admin, session.shop);

  return { dashboardData };
};

/**
 * Generates an SVG path string for a smooth cubic bezier curve
 */
function createSmoothCurve(
  points: number[],
  width: number,
  height: number,
  padding = 4,
) {
  if (!points || points.length < 2) return { path: "", area: "" };
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const usableHeight = height - padding * 2;
  const stepX = width / (points.length - 1);

  const coords = points.map((val, idx) => ({
    x: idx * stepX,
    y: height - padding - ((val - min) / range) * usableHeight,
  }));

  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cpX = p0.x + (p1.x - p0.x) / 2;
    path += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const area = `${path} L ${width} ${height} L 0 ${height} Z`;
  return { path, area };
}

/**
 * Reusable Sparkline component for KPI cards
 */
function CardSparkline({
  data,
  color = "#10b981",
  gradientId,
}: {
  data: number[];
  color?: string;
  gradientId: string;
}) {
  const width = 260;
  const height = 44;
  const { path, area } = createSmoothCurve(data, width, height, 4);

  return (
    <div className="w-full h-11 mt-3 -mb-1 overflow-hidden pointer-events-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradientId})`} />
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export default function DashboardRoute() {
  const { dashboardData } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const isLoading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/app";

  const {
    store,
    metrics,
    salesByChannel,
    lowStockAlerts,
    recentOrders,
  } = dashboardData as DashboardData;

  return (
    <PageContainer
      className={`py-6 max-w-7xl mx-auto transition-opacity duration-200 ${isLoading ? "opacity-60 pointer-events-none" : ""
        }`}
    >
      {/* 1. Overview Header matching the design */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 m-0">
            Overview
          </h1>
          <p className="text-xs text-gray-500 mt-1 mb-0">
            Here&apos;s how {store.name} is performing today.
          </p>
        </div>

        <Link
          to="/app/products"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#0f5132] hover:bg-[#0b3d26] transition-colors shadow-xs no-underline self-start sm:self-auto"
        >
          <Package className="w-3.5 h-3.5" />
          <span>Manage products</span>
        </Link>
      </div>

      {/* 2. Top 4 KPI Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Card 1: Total Revenue */}
        <div className="bg-white border border-gray-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600">
                {metrics.revenue.title}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${metrics.revenue.badge.isPositive !== false
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                    : "bg-rose-50 text-rose-700 border border-rose-200/60"
                  }`}
              >
                {metrics.revenue.badge.text}
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mt-2">
              {metrics.revenue.value}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {metrics.revenue.subtext}
            </div>
          </div>
          <CardSparkline
            data={metrics.revenue.sparkline}
            color={metrics.revenue.badge.isPositive !== false ? "#10b981" : "#ef4444"}
            gradientId={
              metrics.revenue.badge.isPositive !== false
                ? "sparklineRevUp"
                : "sparklineRevDown"
            }
          />
        </div>

        {/* Card 2: Active Orders */}
        <div className="bg-white border border-gray-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600">
                {metrics.orders.title}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/60">
                {metrics.orders.badge.text}
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mt-2">
              {metrics.orders.value}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {metrics.orders.subtext}
            </div>
          </div>
          <CardSparkline
            data={metrics.orders.sparkline}
            color="#0284c7"
            gradientId="sparklineOrders"
          />
        </div>

        {/* Card 3: Total Products */}
        <div className="bg-white border border-gray-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600">
                {metrics.products.title}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${metrics.products.badge.isPositive !== false
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                    : "bg-rose-50 text-rose-700 border border-rose-200/60"
                  }`}
              >
                {metrics.products.badge.text}
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mt-2">
              {metrics.products.value}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {metrics.products.subtext}
            </div>
          </div>
          <CardSparkline
            data={metrics.products.sparkline}
            color={metrics.products.badge.isPositive !== false ? "#10b981" : "#ef4444"}
            gradientId={
              metrics.products.badge.isPositive !== false
                ? "sparklineProdUp"
                : "sparklineProdDown"
            }
          />
        </div>

        {/* Card 4: Critical Stock Alerts */}
        <div className="bg-white border border-gray-200/90 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600">
                {metrics.criticalAlerts.title}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/60">
                {metrics.criticalAlerts.badge.text}
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mt-2">
              {metrics.criticalAlerts.value}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {metrics.criticalAlerts.subtext}
            </div>
          </div>
          <CardSparkline
            data={metrics.criticalAlerts.sparkline}
            color="#f59e0b"
            gradientId="sparklineAlerts"
          />
        </div>
      </div>

      {/* 3. Sales by Channel & All-Time Cumulative Revenue (Multi-Store Extensible) */}
      {salesByChannel && <SalesByChannelSection data={salesByChannel} />}

      {/* 4. Bottom Grid: Equal 50/50 Split (Orders on Left, Low Stock Alerts on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Recent Orders */}
        <div className="bg-white border border-gray-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200/80 text-sky-700 flex items-center justify-center flex-shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900 m-0">
                  Recent orders
                </h2>
                <p className="text-xs text-gray-500 mt-0.5 mb-0">
                  {recentOrders.length > 0
                    ? `${recentOrders.length} latest live customer ${recentOrders.length === 1 ? "order" : "orders"
                    }`
                    : "Live customer orders"}
                </p>
              </div>
            </div>

            <Link
              to="/app/orders"
              className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 hover:underline transition-colors flex items-center gap-1 no-underline"
            >
              <span>View all</span>
              <span>→</span>
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-gray-50 border border-gray-200 text-gray-400 flex items-center justify-center text-lg mb-2">
                🛍️
              </div>
              <h3 className="text-xs font-bold text-gray-900 m-0">
                No orders yet
              </h3>
              <p className="text-[11px] text-gray-500 mt-1 max-w-sm mb-0">
                When customers place orders in your store, they will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="p-3.5 sm:p-4 hover:bg-gray-50/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-900 truncate">
                      {order.name}
                    </span>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {order.fulfillmentStatus === "FULFILLED" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          Fulfilled
                        </span>
                      ) : order.fulfillmentStatus === "PARTIALLY_FULFILLED" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200/70">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                          Partially fulfilled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
                          Unfulfilled
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-gray-900">
                        {order.totalPrice}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-gray-500 truncate mt-1">
                    {order.firstLineItemTitle}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Low Stock Alerts */}
        <div className="bg-white border border-gray-200/90 rounded-xl shadow-xs overflow-hidden">
          {/* Card Header */}
          <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center flex-shrink-0 text-sm">
                ⚠️
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900 m-0">
                  Low stock alerts
                </h2>
                <p className="text-xs text-gray-500 mt-0.5 mb-0">
                  {lowStockAlerts.activeCount > 0
                    ? `${lowStockAlerts.activeCount} ${lowStockAlerts.activeCount === 1 ? "item" : "items"
                    } at or below reorder point`
                    : lowStockAlerts.items.length > 0
                      ? "0 active alerts · Showing recently resolved items"
                      : "0 items at or below reorder point"}
                </p>
              </div>
            </div>

            <Link
              to="/app/low-stock?status=ACTIVE"
              className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 hover:underline transition-colors flex items-center gap-1 no-underline"
            >
              <span>View all</span>
              <span>→</span>
            </Link>
          </div>

          {/* Alert Items List or Clean Empty State */}
          {lowStockAlerts.items.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center mb-2">
                <Check className="w-5 h-5" />
              </div>
              <h3 className="text-xs font-bold text-gray-900 m-0">
                All stock healthy
              </h3>
              <p className="text-[11px] text-gray-500 mt-1 max-w-sm mb-3">
                There are no active stock alerts at this time. All tracked inventory
                is currently above reorder thresholds.
              </p>
              <Link
                to="/app/low-stock"
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors no-underline"
              >
                Manage Threshold Rules
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {lowStockAlerts.items.map((alert) => (
                <div
                  key={alert.id}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/70 transition-colors"
                >
                  {/* Product Thumbnail & Titles */}
                  <div className="flex items-center gap-3 min-w-0">
                    {alert.imageUrl ? (
                      <img
                        src={alert.imageUrl}
                        alt={alert.productTitle}
                        className="w-11 h-11 rounded-lg border border-gray-200/80 object-cover bg-gray-50 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg border border-gray-200/80 bg-gray-100 flex items-center justify-center text-lg flex-shrink-0 text-gray-400">
                        📦
                      </div>
                    )}

                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-gray-900 truncate">
                        {alert.productTitle}
                        {alert.variantTitle &&
                          alert.variantTitle !== "Default Title" && (
                            <span className="text-gray-600 font-normal">
                              {" "}
                              — {alert.variantTitle}
                            </span>
                          )}
                      </span>
                      <span className="text-[11px] text-gray-500 truncate mt-0.5">
                        {alert.sku ? `${alert.sku} · ` : ""}
                        {alert.vendor || alert.locationName || "Store Location"}
                      </span>
                    </div>
                  </div>

                  {/* Stock Status Badge & Count */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {alert.status === "RESOLVED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Resolved
                      </span>
                    ) : alert.isOutOfStock ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 text-red-700 border border-red-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                        Out
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                        Low
                      </span>
                    )}

                    <span className="text-[11px] font-medium text-gray-600">
                      <strong
                        className={
                          alert.status === "RESOLVED"
                            ? "text-emerald-700"
                            : alert.isOutOfStock
                              ? "text-red-700"
                              : "text-amber-800"
                        }
                      >
                        {alert.available} left
                      </strong>{" "}
                      / Reorder at {alert.threshold}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const errorMessage =
    error instanceof Error ? error.message : "Failed to load dashboard data.";

  return (
    <PageContainer>
      <ErrorState
        title="Something went wrong."
        message={`We could not load your store metrics: ${errorMessage}`}
        onRetry={() => window.location.reload()}
      />
    </PageContainer>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
