import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import {
  Link,
  useLoaderData,
  useNavigate,
  useNavigation,
  useRouteError,
} from "react-router";
import { useRef, useCallback, useState, useEffect } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getLowStockAlerts } from "../services/low-stock.server";
import { getAppSettings } from "../services/settings.server";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  StatCard,
  Badge,
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Banner,
  EmptyState,
  TableSkeletonRows,
  Pagination,
  ErrorState,
} from "../components/ui";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const statusFilter = url.searchParams.get("status") || "ALL";
  const searchQuery = url.searchParams.get("query") || "";

  // Query existing SQLite alerts and merchant settings in parallel
  const [allAlerts, settings] = await Promise.all([
    getLowStockAlerts(session.shop),
    getAppSettings(session.shop),
  ]);

  const activeCount = allAlerts.filter((a) => a.status === "ACTIVE").length;
  const resolvedCount = allAlerts.filter((a) => a.status === "RESOLVED").length;

  // Apply in-memory filtering for responsive merchant search without breaking DB schema
  let filteredAlerts = allAlerts;

  if (statusFilter === "ACTIVE") {
    filteredAlerts = filteredAlerts.filter((a) => a.status === "ACTIVE");
  } else if (statusFilter === "RESOLVED") {
    filteredAlerts = filteredAlerts.filter((a) => a.status === "RESOLVED");
  }

  if (searchQuery.trim().length > 0) {
    const q = searchQuery.toLowerCase().trim();
    filteredAlerts = filteredAlerts.filter(
      (a) =>
        (a.productTitle && a.productTitle.toLowerCase().includes(q)) ||
        (a.variantTitle && a.variantTitle.toLowerCase().includes(q)) ||
        (a.sku && a.sku.toLowerCase().includes(q)) ||
        (a.locationName && a.locationName.toLowerCase().includes(q)) ||
        a.inventoryItemId.includes(q),
    );
  }

  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = 15;
  const totalFilteredCount = filteredAlerts.length;
  const totalPages = Math.ceil(totalFilteredCount / pageSize) || 1;
  const validPage = Math.min(page, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const paginatedAlerts = filteredAlerts.slice(startIndex, startIndex + pageSize);

  const hasNextPage = validPage < totalPages;
  const hasPreviousPage = validPage > 1;

  return {
    alerts: paginatedAlerts,
    totalCount: allAlerts.length,
    activeCount,
    resolvedCount,
    configuredThreshold: settings.lowStockThreshold,
    pagination: {
      page: validPage,
      pageSize,
      totalPages,
      totalItems: totalFilteredCount,
      hasNextPage,
      hasPreviousPage,
    },
    filters: {
      status: statusFilter,
      query: searchQuery,
    },
    shop: session.shop,
  };
};

export default function LowStockAlertsPage() {
  const {
    alerts,
    totalCount,
    activeCount,
    resolvedCount,
    configuredThreshold,
    pagination,
    filters,
  } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const navigation = useNavigation();

  const [searchValue, setSearchValue] = useState(filters.query);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSearchValue(filters.query);
  }, [filters.query]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  const isLoading =
    navigation.state === "loading" &&
    navigation.location?.pathname === "/app/low-stock";
  const hasActiveFilters = Boolean(
    filters.query || (filters.status && filters.status !== "ALL"),
  );

  const handleFilterUpdate = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(window.location.search);
      if (value && value !== "ALL") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      params.delete("page");
      navigate(`/app/low-stock${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [navigate],
  );

  const handleSearchInput = useCallback(
    (val: string) => {
      setSearchValue(val);
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      searchTimerRef.current = setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        if (val.trim()) {
          params.set("query", val.trim());
        } else {
          params.delete("query");
        }
        params.delete("page");
        navigate(`/app/low-stock${params.toString() ? `?${params.toString()}` : ""}`);
      }, 400);
    },
    [navigate],
  );

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
      const params = new URLSearchParams(window.location.search);
      if (searchValue.trim()) {
        params.set("query", searchValue.trim());
      } else {
        params.delete("query");
      }
      params.delete("page");
      navigate(`/app/low-stock${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [navigate, searchValue],
  );

  const handleClearFilters = useCallback(() => {
    setSearchValue("");
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    navigate("/app/low-stock");
  }, [navigate]);

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams();
    if (filters.status && filters.status !== "ALL") {
      params.set("status", filters.status);
    }
    if (filters.query) {
      params.set("query", filters.query);
    }
    params.set("page", String(newPage));
    navigate(`?${params.toString()}`);
  };

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        title="Low Stock Alerts"
        subtitle="Automated inventory threshold monitoring, email dispatch logs, and recovery tracking"
        badge={
          <Badge tone={activeCount > 0 ? "critical" : "success"}>
            {activeCount} Active {activeCount === 1 ? "Alert" : "Alerts"}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/app/products"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
            >
              View Products
            </Link>
            <Link
              to="/app/settings"
              className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
            >
              Alert Settings
            </Link>
          </div>
        }
      />

      {/* System Status Banner */}
      <Banner
        tone="info"
        title={`Automated Threshold Monitoring Active (${configuredThreshold} Units)`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>
            ShopAway actively evaluates the webhook against your configured threshold of <strong>{configuredThreshold} units</strong>.
            When an item drops below {configuredThreshold}, an active alert is recorded and email is dispatched. When stock recovers to {configuredThreshold} or above, the incident resolves automatically.
          </span>
          {/* <Link
            to="/app/settings"
            className="text-xs font-semibold text-sky-800 hover:text-sky-950 underline whitespace-nowrap self-start sm:self-center"
          >
            Adjust Threshold →
          </Link> */}
        </div>
      </Banner>

      {/* Interactive Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Link
          to={`?status=ACTIVE${filters.query ? `&query=${encodeURIComponent(filters.query)}` : ""}`}
          className="no-underline block"
        >
          <StatCard
            label="Active Alerts"
            value={activeCount}
            subtext={
              activeCount > 0
                ? "Items requiring replenishment (Click to filter)"
                : "All items healthy (Click to filter)"
            }
            icon="⚠️"
            iconBg={activeCount > 0 ? "bg-red-50" : "bg-emerald-50"}
            iconColor={activeCount > 0 ? "text-red-700" : "text-emerald-700"}
            className={
              filters.status === "ACTIVE"
                ? "ring-2 ring-red-500 border-transparent shadow-sm"
                : ""
            }
          />
        </Link>

        <Link
          to={`?status=RESOLVED${filters.query ? `&query=${encodeURIComponent(filters.query)}` : ""}`}
          className="no-underline block"
        >
          <StatCard
            label="Resolved Alerts"
            value={resolvedCount}
            subtext="Stock recovered to healthy levels (Click to filter)"
            icon="✅"
            iconBg="bg-emerald-50"
            iconColor="text-emerald-700"
            className={
              filters.status === "RESOLVED"
                ? "ring-2 ring-emerald-500 border-transparent shadow-sm"
                : ""
            }
          />
        </Link>

        <Link
          to={`?status=ALL${filters.query ? `&query=${encodeURIComponent(filters.query)}` : ""}`}
          className="no-underline block"
        >
          <StatCard
            label="Total Recorded"
            value={totalCount}
            subtext="Lifetime alert history (Click to view all)"
            icon="📋"
            iconBg="bg-sky-50"
            iconColor="text-sky-700"
            className={
              filters.status === "ALL"
                ? "ring-2 ring-sky-500 border-transparent shadow-sm"
                : ""
            }
          />
        </Link>
      </div>

      {/* Search & Filter Bar using Shopify Polaris Web Components */}
      <Card className="mb-5">
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 flex-wrap"
          >
            {/* Search Input using Polaris Web Component */}
            <div className="flex-1 min-w-[240px]">
              <s-search-field
                label="Search alerts"
                labelAccessibilityVisibility="exclusive"
                placeholder="Search alerts by product, variant, SKU, or location..."
                value={searchValue}
                onInput={(e) => {
                  const val = e.currentTarget.value ?? "";
                  handleSearchInput(val);
                }}
              />
            </div>

            {/* Status Dropdown using Polaris Web Component */}
            <div className="min-w-[180px]">
              <s-select
                label="Alert Status"
                value={filters.status}
                onChange={(e) => {
                  const val = e.currentTarget.value ?? "ALL";
                  handleFilterUpdate("status", val);
                }}
              >
                <s-option value="ALL">All Alerts</s-option>
                <s-option value="ACTIVE">Active Alerts Only</s-option>
                <s-option value="RESOLVED">Resolved Alerts Only</s-option>
              </s-select>
            </div>

            {/* Clear Filters using Polaris Web Component */}
            {hasActiveFilters && (
              <div className="flex items-center pb-1">
                <s-button
                  variant="tertiary"
                  onClick={handleClearFilters}
                >
                  Clear Filters
                </s-button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Alerts Table Card */}
      <Card>
        <CardHeader
          actions={
            <span className="text-xs text-gray-500 font-medium">
              Showing {alerts.length} of {totalCount} records
            </span>
          }
        >
          <CardTitle>Low Stock Alert History</CardTitle>
          <CardDescription>
            Audit log of inventory breaches, current available counts, and automated resolution timestamps
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {alerts.length === 0 && !isLoading ? (
            <div className="p-6">
              <EmptyState
                title={hasActiveFilters ? "No alerts match your filter criteria" : "No low-stock alerts"}
                description={
                  hasActiveFilters
                    ? "Try adjusting your search query or selecting 'All Alerts' to review complete history."
                    : "When an inventory item falls below the safety threshold, automated alerts and merchant notifications will appear here automatically."
                }
                action={
                  hasActiveFilters ? (
                    <Link
                      to="/app/low-stock"
                      className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium bg-white text-gray-800 border border-gray-300 shadow-xs hover:bg-gray-50 transition-colors"
                    >
                      Clear All Filters
                    </Link>
                  ) : undefined
                }
                icon={
                  <svg
                    className="w-6 h-6 text-gray-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                  </svg>
                }
              />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Variant</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead>Threshold</TableHead>
                    <TableHead>Triggered At</TableHead>
                    <TableHead>Resolved At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableSkeletonRows rows={5} columns={9} />
                  ) : (
                    alerts.map((alert) => (
                      <TableRow key={alert.id}>
                        {/* Status */}
                        <TableCell>
                          <Badge
                            tone={alert.status === "ACTIVE" ? "critical" : "success"}
                          >
                            {alert.status}
                          </Badge>
                        </TableCell>

                        {/* Product */}
                        <TableCell>
                          <strong className="text-gray-900">
                            {alert.productTitle || `Item #${alert.inventoryItemId}`}
                          </strong>
                        </TableCell>

                        {/* Variant */}
                        <TableCell>
                          {alert.variantTitle ? (
                            <span className="text-gray-700">{alert.variantTitle}</span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </TableCell>

                        {/* SKU */}
                        <TableCell mono>
                          {alert.sku || <span className="text-gray-400">—</span>}
                        </TableCell>

                        {/* Location */}
                        <TableCell>
                          {alert.locationName || `Location #${alert.locationId}`}
                        </TableCell>

                        {/* Stock Level */}
                        <TableCell>
                          <span
                            className={`font-bold ${alert.status === "ACTIVE"
                              ? "text-red-700"
                              : "text-gray-900"
                              }`}
                          >
                            {alert.available} units
                          </span>
                        </TableCell>

                        {/* Threshold */}
                        <TableCell className="text-gray-500">
                          {alert.threshold}
                        </TableCell>

                        {/* Created At */}
                        <TableCell className="text-xs text-gray-500 whitespace-nowrap">
                          {new Date(alert.createdAt).toLocaleString(undefined, {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </TableCell>

                        {/* Resolved At */}
                        <TableCell className="text-xs text-gray-500 whitespace-nowrap">
                          {alert.resolvedAt ? (
                            <span className="text-emerald-700 font-medium">
                              {new Date(alert.resolvedAt).toLocaleString(undefined, {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </span>
                          ) : (
                            <span className="text-red-600 italic">Unresolved</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              <Pagination
                hasNextPage={pagination.hasNextPage}
                hasPreviousPage={pagination.hasPreviousPage}
                isLoading={isLoading}
                onNextPage={() => handlePageChange(pagination.page + 1)}
                onPreviousPage={() => handlePageChange(pagination.page - 1)}
                infoText={`Showing ${alerts.length} of ${pagination.totalItems} alerts (Page ${pagination.page} of ${pagination.totalPages})`}
              />
            </>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const errorMessage =
    error instanceof Error ? error.message : "Failed to load low stock alerts.";

  return (
    <PageContainer>
      <PageHeader
        title="Low Stock Alerts"
        subtitle="Error loading alerts"
      />
      <ErrorState
        title="Something went wrong."
        message={errorMessage}
        onRetry={() => window.location.reload()}
      />
    </PageContainer>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
