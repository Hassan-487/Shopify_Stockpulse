import type { ActionFunctionArgs, LoaderFunctionArgs, HeadersFunction } from "react-router";
import {
  useLoaderData,
  useNavigate,
  useNavigation,
  useFetcher,
  useRouteError,
} from "react-router";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  RefreshCw,
  AlertTriangle,
  TrendingUp,
  Clock,
  Layers,
  Search,
  CheckCircle2,
  Calendar,
  Filter,
} from "lucide-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  getInventoryForecastPageData,
  triggerManualForecastSync,
} from "../services/shopify/inventory-forecast.server";
import type { InventoryForecast, ForecastRisk } from "../services/forecast/types";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Badge,
  Banner,
  EmptyState,
  Pagination,
  StatCard,
  type BadgeTone,
} from "../components/ui";
import { ForecastDetailDrawer } from "../components/inventory/ForecastDetailDrawer";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "refresh_sync") {
    try {
      const result = await triggerManualForecastSync(admin, session.shop);
      return Response.json(result);
    } catch (err: any) {
      return Response.json(
        {
          success: false,
          error: err instanceof Error ? err.message : "Failed to trigger sync",
        },
        { status: 500 },
      );
    }
  }

  return Response.json({ success: false, error: "Unknown action" }, { status: 400 });
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const query = url.searchParams.get("query") || "";
  const risk = url.searchParams.get("risk") || "ALL";
  const trend = url.searchParams.get("trend") || "ALL";
  const locationId = url.searchParams.get("locationId") || "ALL";
  const showNoSales = url.searchParams.get("showNoSales") === "true";
  const horizon = Number(url.searchParams.get("horizon")) || 14;
  const sort = url.searchParams.get("sort") || "DEFAULT";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const pageSize = 50;

  const data = await getInventoryForecastPageData({
    admin,
    shop: session.shop,
    filters: {
      query,
      risk,
      trend,
      locationId,
      showNoSales,
      horizon,
      sort,
      page,
      pageSize,
    },
  });

  return {
    ...data,
    filters: {
      query,
      risk,
      trend,
      locationId,
      showNoSales,
      horizon,
      sort,
      page,
    },
  };
};

export default function InventoryForecastRoute() {
  const {
    items,
    summary,
    totalFiltered,
    page,
    pageSize,
    totalPages,
    availableLocations,
    syncState,
    filters,
  } = useLoaderData<typeof loader>();

  const navigate = useNavigate();
  const navigation = useNavigation();
  const syncFetcher = useFetcher<typeof action>();

  const [selectedForecast, setSelectedForecast] = useState<InventoryForecast | null>(null);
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

  const isSyncing =
    syncState.status === "RUNNING" ||
    syncFetcher.state === "submitting" ||
    (syncFetcher.data as any)?.status === "RUNNING";

  const updateFilters = useCallback(
    (updates: Record<string, string | number | boolean | null>) => {
      const params = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "" || value === "ALL" || value === false) {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      }
      // Reset page to 1 on filter changes unless changing page itself
      if (!updates.page) {
        params.delete("page");
      }
      navigate(`?${params.toString()}`);
    },
    [navigate],
  );

  const handleSearchChange = (val: string) => {
    setSearchValue(val);
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = setTimeout(() => {
      updateFilters({ query: val.trim() });
    }, 350);
  };

  const getRiskTone = (risk: ForecastRisk): BadgeTone => {
    switch (risk) {
      case "OUT_OF_STOCK":
      case "HIGH":
        return "critical";
      case "MEDIUM":
        return "warning";
      case "LOW":
        return "info";
      case "HEALTHY":
        return "success";
      default:
        return "neutral";
    }
  };

  const getDataQualityTone = (dq: string): BadgeTone => {
    switch (dq) {
      case "GOOD":
        return "success";
      case "MODERATE":
        return "info";
      case "LIMITED":
        return "warning";
      default:
        return "neutral";
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Inventory Forecasting"
        subtitle="Statistical demand models, inventory forward projections, and estimated stockout dates based on recent sales."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => syncFetcher.submit({ intent: "refresh_sync" }, { method: "post" })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all ${
                isSyncing
                  ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 cursor-pointer"
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-indigo-600" : ""}`} />
              <span>{isSyncing ? "Syncing Sales..." : "Refresh Forecast"}</span>
            </button>
          </div>
        }
      />

      {/* Sync in-progress banner */}
      {isSyncing && (
        <Banner tone="info" title="Sales & Inventory Synchronization in Progress">
          ShopAway is synchronizing recent orders and inventory levels in the background. Forecasts will automatically reflect newly recorded transactions.
        </Banner>
      )}

      {/* Sync Error banner */}
      {syncState.lastError && (
        <Banner tone="critical" title="Synchronization Error">
          {syncState.lastError}
        </Banner>
      )}

      {/* Order History Limit Notice */}
      <Banner tone="info">
        Based on standard Shopify order access scopes, demand models analyze the last {syncState.orderLimitDays} complete days of sales ending yesterday. Completed buyer orders establish baseline rate calculations; returns are retained as buyer intent.
      </Banner>

      {/* Summary KPI Cards from real results */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Variants at Risk"
          value={summary.variantsAtRisk}
          subtext="Immediate stockout or under 7 days left"
          icon={<AlertTriangle className="w-5 h-5" />}
          iconBg="bg-red-50"
          iconColor="text-red-700"
          onClick={() => updateFilters({ risk: "HIGH" })}
        />

        <StatCard
          label="Estimated Stockouts"
          value={summary.stockoutsWithin14Days}
          subtext="Projected to run out within 14 days"
          icon={<Clock className="w-5 h-5" />}
          iconBg="bg-amber-50"
          iconColor="text-amber-700"
          onClick={() => updateFilters({ risk: "MEDIUM" })}
        />

        <StatCard
          label="Increasing Demand"
          value={summary.increasingDemandCount}
          subtext="Damped Holt weekly change > 15%"
          icon={<TrendingUp className="w-5 h-5" />}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-700"
          onClick={() => updateFilters({ trend: "INCREASING" })}
        />

        <StatCard
          label="Insufficient Data"
          value={summary.insufficientDataCount}
          subtext="Under 7 observed or 3 non-zero days"
          icon={<Layers className="w-5 h-5" />}
          iconBg="bg-sky-50"
          iconColor="text-sky-700"
          onClick={() => updateFilters({ risk: "INSUFFICIENT_DATA" })}
        />
      </div>

      {/* Filter & Horizon Bar */}
      <Card className="mb-5">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-end justify-between gap-3 flex-wrap">
            {/* Search Input using Polaris Web Component */}
            <div className="flex-1 min-w-[240px]">
              <s-search-field
                label="Search product or SKU"
                labelAccessibilityVisibility="exclusive"
                placeholder="Search products or SKU..."
                value={searchValue}
                onInput={(e) => handleSearchChange(e.currentTarget.value ?? "")}
              />
            </div>

            {/* Risk Filter */}
            <div className="min-w-[150px]">
              <s-select
                label="Risk Level"
                value={filters.risk}
                onChange={(e) => updateFilters({ risk: e.currentTarget.value ?? "ALL" })}
              >
                <s-option value="ALL">All Risk Levels</s-option>
                <s-option value="OUT_OF_STOCK">Out of Stock</s-option>
                <s-option value="HIGH">High (≤ 7 days)</s-option>
                <s-option value="MEDIUM">Medium (≤ 14 days)</s-option>
                <s-option value="LOW">Low (≤ 30 days)</s-option>
                <s-option value="HEALTHY">Healthy (&gt; 30 days)</s-option>
                <s-option value="INSUFFICIENT_DATA">Insufficient Data</s-option>
                <s-option value="NO_RECENT_DEMAND">No Recent Demand</s-option>
              </s-select>
            </div>

            {/* Trend Filter */}
            <div className="min-w-[130px]">
              <s-select
                label="Demand Trend"
                value={filters.trend}
                onChange={(e) => updateFilters({ trend: e.currentTarget.value ?? "ALL" })}
              >
                <s-option value="ALL">All Trends</s-option>
                <s-option value="INCREASING">Increasing</s-option>
                <s-option value="STABLE">Stable</s-option>
                <s-option value="DECREASING">Decreasing</s-option>
                <s-option value="UNKNOWN">Unknown</s-option>
              </s-select>
            </div>

            {/* Location Filter */}
            {availableLocations.length > 1 && (
              <div className="min-w-[140px]">
                <s-select
                  label="Location"
                  value={filters.locationId}
                  onChange={(e) => updateFilters({ locationId: e.currentTarget.value ?? "ALL" })}
                >
                  <s-option value="ALL">All Locations</s-option>
                  {availableLocations.map((loc) => (
                    <s-option key={loc.id} value={loc.id}>
                      {loc.name}
                    </s-option>
                  ))}
                </s-select>
              </div>
            )}

            {/* Horizon Selector (7, 14, 30 days) */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-gray-600">Forecast Horizon</span>
              <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
                {[7, 14, 30].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => updateFilters({ horizon: h })}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                      filters.horizon === h
                        ? "bg-white text-indigo-700 shadow-2xs font-bold"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {h}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Toggle for zero-sale variants */}
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-600">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filters.showNoSales}
                onChange={(e) => updateFilters({ showNoSales: e.target.checked })}
                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4"
              />
              <span>Show variants with no recent sales</span>
            </label>

            <span className="text-gray-400">
              Showing {items.length} of {totalFiltered} variants
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Main Forecast Table */}
      <Card>
        {items.length === 0 ? (
          <EmptyState
            title="No matching variants found"
            description="No product variants matched your search or risk filters. Try clearing filters or enabling variants with no recent sales."
            action={
              <button
                type="button"
                onClick={() => navigate("?")}
                className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 shadow-2xs"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Variant</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                  <TableHead className="text-right">Daily Demand</TableHead>
                  <TableHead className="text-right">{filters.horizon}d Forecast</TableHead>
                  <TableHead className="text-right">Days Remaining</TableHead>
                  <TableHead>Estimated Stockout</TableHead>
                  <TableHead>Trend</TableHead>
                  <TableHead>Risk</TableHead>
                  <TableHead>Data Quality</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => {
                  const horizonDemandSum = row.forecast
                    .slice(0, filters.horizon)
                    .reduce((acc, f) => acc + f.demand, 0);

                  return (
                    <TableRow
                      key={row.variantId}
                      className="cursor-pointer hover:bg-gray-50/80 transition-colors"
                      onClick={() => setSelectedForecast(row)}
                    >
                      <TableCell className="font-semibold text-gray-900 max-w-[200px]">
                        <div className="truncate">{row.productTitle}</div>
                        {row.sku && (
                          <span className="text-[11px] font-mono text-gray-400 block truncate">
                            {row.sku}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-gray-700 text-xs">
                        {row.variantTitle}
                      </TableCell>

                      <TableCell className="text-right font-medium text-gray-900 text-xs">
                        <span
                          className={
                            row.currentInventory <= 0
                              ? "text-red-700 font-bold"
                              : "text-gray-900"
                          }
                        >
                          {row.currentInventory}
                        </span>
                      </TableCell>

                      <TableCell className="text-right text-xs">
                        <span className="font-semibold text-gray-900">
                          {row.expectedDailyDemand}
                        </span>
                        <span className="text-gray-400 text-[10px] block">
                          obs: {row.averageDailyDemand}/d
                        </span>
                      </TableCell>

                      <TableCell className="text-right font-semibold text-indigo-700 text-xs">
                        {Math.round(horizonDemandSum)}
                      </TableCell>

                      <TableCell className="text-right text-xs">
                        {row.daysOfInventoryRemaining !== null ? (
                          <span
                            className={
                              row.daysOfInventoryRemaining <= 7
                                ? "text-red-700 font-bold"
                                : row.daysOfInventoryRemaining <= 14
                                  ? "text-amber-700 font-semibold"
                                  : "text-gray-800"
                            }
                          >
                            {row.daysOfInventoryRemaining} d
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-xs">
                        {row.predictedStockoutDate ? (
                          <span className="font-semibold text-gray-900 whitespace-nowrap">
                            Estimated stockout: {row.predictedStockoutDate}
                          </span>
                        ) : row.risk === "OUT_OF_STOCK" ? (
                          <span className="text-red-700 font-bold">Currently Stocked Out</span>
                        ) : (
                          <span className="text-gray-400">Beyond {filters.horizon}d</span>
                        )}
                      </TableCell>

                      <TableCell className="text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            row.trend === "INCREASING"
                              ? "text-emerald-700 font-semibold"
                              : row.trend === "DECREASING"
                                ? "text-red-700"
                                : "text-gray-600"
                          }`}
                        >
                          {row.trend === "INCREASING" && <TrendingUp className="w-3.5 h-3.5" />}
                          <span>{row.trend}</span>
                        </span>
                      </TableCell>

                      <TableCell>
                        <Badge tone={getRiskTone(row.risk)}>
                          {row.risk.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>

                      <TableCell>
                        <Badge tone={getDataQualityTone(row.dataQuality)}>
                          {row.dataQuality}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Server-side Pagination */}
        {totalPages > 1 && (
          <Pagination
            hasNextPage={page < totalPages}
            hasPreviousPage={page > 1}
            onNextPage={() => updateFilters({ page: page + 1 })}
            onPreviousPage={() => updateFilters({ page: page - 1 })}
            infoText={`Page ${page} of ${totalPages} (${totalFiltered} variants)`}
          />
        )}
      </Card>

      {/* On-demand Variant Detail Drawer */}
      <ForecastDetailDrawer
        forecast={selectedForecast}
        isOpen={selectedForecast !== null}
        onClose={() => setSelectedForecast(null)}
        horizon={filters.horizon}
      />
    </PageContainer>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
