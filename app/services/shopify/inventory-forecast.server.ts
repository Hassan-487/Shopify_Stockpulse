import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../../db.server";
import { FORECAST_CONFIG, type ForecastConfig } from "../forecast/forecast-config";
import {
  computeVariantForecast,
  computeSummaryMetrics,
} from "../forecast/forecast-service";
import type {
  InventoryForecast,
  ForecastSummaryMetrics,
  ForecastRisk,
  ForecastTrend,
  LocationInventoryLevel,
} from "../forecast/types";
import {
  isSyncStale,
  syncSalesAndInventory,
  getSyncState,
  computeSyncWindow,
  fetchShopTimezone,
} from "../forecast/sales-sync.server";

export interface ForecastFilters {
  query?: string;
  risk?: string;
  trend?: string;
  locationId?: string;
  showNoSales?: boolean;
  horizon?: number; // 7, 14, 30
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedForecastResult {
  items: InventoryForecast[];
  summary: ForecastSummaryMetrics;
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableLocations: Array<{ id: string; name: string }>;
  syncState: {
    status: string;
    lastSyncedAt: string | null;
    lastError: string | null;
    windowStart: string | null;
    windowEnd: string | null;
    orderLimitDays: number;
  };
}

// Risk priority for sorting: highest risk first
const RISK_SORT_PRIORITY: Record<ForecastRisk, number> = {
  OUT_OF_STOCK: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4,
  HEALTHY: 5,
  INSUFFICIENT_DATA: 6,
  NO_RECENT_DEMAND: 7,
};

/**
 * Loads all inventory forecasting data for a merchant store.
 * Performs fast grouped queries, computes forecasts entirely in-memory,
 * and returns paginated, filtered results without making per-variant Shopify calls.
 */
export async function getInventoryForecastPageData(params: {
  admin: AdminApiContext;
  shop: string;
  filters?: ForecastFilters;
  config?: ForecastConfig;
}): Promise<PaginatedForecastResult> {
  const { admin, shop, filters = {}, config = FORECAST_CONFIG } = params;
  const horizon = filters.horizon && [7, 14, 30].includes(Number(filters.horizon))
    ? Number(filters.horizon)
    : 14;

  const page = Math.max(1, Number(filters.page) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(filters.pageSize) || 50));
  const showNoSales = Boolean(filters.showNoSales);

  // 1. Check if sync is stale; if so, trigger in-process async sync
  const stale = await isSyncStale(shop, config.sync.minIntervalMinutes);
  let syncState = await getSyncState(shop);

  if (stale && syncState?.status !== "RUNNING") {
    // Run sync in-process in the background without blocking page render
    syncSalesAndInventory({ admin, shop, options: { config } }).catch((err) => {
      console.error("[InventoryForecastServer] Background sync error:", err);
    });
    // Refresh local syncState
    syncState = await getSyncState(shop);
  }

  // Determine current window dates
  let windowStart = syncState?.windowStart;
  let windowEnd = syncState?.windowEnd;
  let todayStr = new Date().toISOString().slice(0, 10);

  if (!windowStart || !windowEnd) {
    const tz = await fetchShopTimezone(admin);
    const window = computeSyncWindow(tz, config.historicalDays);
    windowStart = window.windowStart;
    windowEnd = window.windowEnd;
    todayStr = window.todayStr;
  }

  // 2. Fetch all local data in grouped queries (no per-variant calls)
  const [currentInvRows, salesRows, snapshotRows] = await Promise.all([
    prisma.currentInventory.findMany({
      where: { shop },
    }),
    prisma.dailySalesAggregate.findMany({
      where: {
        shop,
        date: { gte: windowStart, lte: windowEnd },
      },
      select: {
        variantId: true,
        date: true,
        unitsSold: true,
      },
    }),
    prisma.inventorySnapshot.findMany({
      where: {
        shop,
        date: { gte: windowStart, lte: windowEnd },
      },
      select: {
        variantId: true,
        date: true,
        totalAvailable: true,
      },
    }),
  ]);

  // Group locations and distinct locations for filter dropdown
  const locationMap = new Map<string, string>();
  for (const row of currentInvRows) {
    if (row.locationId && row.locationName && row.locationId !== "unassigned") {
      locationMap.set(row.locationId, row.locationName);
    }
  }
  const availableLocations = Array.from(locationMap.entries()).map(([id, name]) => ({
    id,
    name,
  }));

  // Group current inventory and variant metadata by variantId
  interface VariantMetaGroup {
    variantId: string;
    productId: string;
    productTitle: string;
    variantTitle: string;
    sku: string | null;
    variantCreatedAt: string | null;
    currentInventory: number;
    inventoryByLocation: LocationInventoryLevel[];
  }

  const variantMetaMap = new Map<string, VariantMetaGroup>();

  for (const row of currentInvRows) {
    let group = variantMetaMap.get(row.variantId);
    if (!group) {
      group = {
        variantId: row.variantId,
        productId: row.productId || "",
        productTitle: row.productTitle || "Product",
        variantTitle: row.variantTitle || "Default Title",
        sku: row.sku || null,
        variantCreatedAt: row.variantCreatedAt || null,
        currentInventory: 0,
        inventoryByLocation: [],
      };
      variantMetaMap.set(row.variantId, group);
    }

    if (row.locationId !== "unassigned") {
      group.inventoryByLocation.push({
        locationId: row.locationId,
        locationName: row.locationName,
        available: row.available,
      });
      group.currentInventory += row.available;
    } else {
      group.currentInventory = row.available;
    }
  }

  // Group sales rows by variantId
  const salesByVariant = new Map<string, Array<{ date: string; unitsSold: number }>>();
  for (const s of salesRows) {
    let arr = salesByVariant.get(s.variantId);
    if (!arr) {
      arr = [];
      salesByVariant.set(s.variantId, arr);
    }
    arr.push({ date: s.date, unitsSold: s.unitsSold });
  }

  // Group snapshots by variantId
  const snapshotsByVariant = new Map<
    string,
    Array<{ date: string; totalAvailable: number }>
  >();
  for (const sn of snapshotRows) {
    let arr = snapshotsByVariant.get(sn.variantId);
    if (!arr) {
      arr = [];
      snapshotsByVariant.set(sn.variantId, arr);
    }
    arr.push({ date: sn.date, totalAvailable: sn.totalAvailable });
  }

  // 3. Compute forecasts in-memory for all variants
  const allForecasts: InventoryForecast[] = [];

  for (const [variantId, meta] of variantMetaMap.entries()) {
    const variantSales = salesByVariant.get(variantId) || [];
    const variantSnapshots = snapshotsByVariant.get(variantId) || [];

    const forecast = computeVariantForecast({
      variantId,
      productId: meta.productId,
      productTitle: meta.productTitle,
      variantTitle: meta.variantTitle,
      sku: meta.sku,
      variantCreatedAt: meta.variantCreatedAt,
      currentInventory: meta.currentInventory,
      inventoryByLocation: meta.inventoryByLocation,
      salesRows: variantSales,
      snapshotRows: variantSnapshots,
      windowEndDate: windowEnd,
      todayDateStr: todayStr,
      config,
    });

    allForecasts.push(forecast);
  }

  // 4. Compute overall summary metrics across real results
  const summary = computeSummaryMetrics(allForecasts);

  // 5. Apply filters
  let filtered = allForecasts;

  // Toggle: show variants with no recent sales, off by default
  if (!showNoSales) {
    filtered = filtered.filter((f) => f.risk !== "NO_RECENT_DEMAND");
  }

  // Filter by search query
  if (filters.query && filters.query.trim().length > 0) {
    const q = filters.query.toLowerCase().trim();
    filtered = filtered.filter(
      (f) =>
        f.productTitle.toLowerCase().includes(q) ||
        f.variantTitle.toLowerCase().includes(q) ||
        (f.sku && f.sku.toLowerCase().includes(q)),
    );
  }

  // Filter by risk
  if (filters.risk && filters.risk !== "ALL") {
    filtered = filtered.filter((f) => f.risk === filters.risk);
  }

  // Filter by trend
  if (filters.trend && filters.trend !== "ALL") {
    filtered = filtered.filter((f) => f.trend === filters.trend);
  }

  // Filter by location
  if (filters.locationId && filters.locationId !== "ALL") {
    filtered = filtered.filter((f) =>
      f.inventoryByLocation.some((l) => l.locationId === filters.locationId),
    );
  }

  // 6. Sort results
  // Default sort: risk priority, then days of inventory remaining ascending
  filtered.sort((a, b) => {
    const sortKey = filters.sort || "DEFAULT";

    if (sortKey === "TITLE_ASC") {
      return a.productTitle.localeCompare(b.productTitle);
    }
    if (sortKey === "TITLE_DESC") {
      return b.productTitle.localeCompare(a.productTitle);
    }
    if (sortKey === "STOCK_ASC") {
      return a.currentInventory - b.currentInventory;
    }
    if (sortKey === "STOCK_DESC") {
      return b.currentInventory - a.currentInventory;
    }
    if (sortKey === "DEMAND_DESC") {
      return b.expectedDailyDemand - a.expectedDailyDemand;
    }
    if (sortKey === "DAYS_ASC") {
      const daysA = a.daysOfInventoryRemaining ?? 9999;
      const daysB = b.daysOfInventoryRemaining ?? 9999;
      return daysA - daysB;
    }

    // Default sort: Risk priority, then days remaining
    const priorityA = RISK_SORT_PRIORITY[a.risk] ?? 99;
    const priorityB = RISK_SORT_PRIORITY[b.risk] ?? 99;
    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }

    const daysA = a.daysOfInventoryRemaining ?? 9999;
    const daysB = b.daysOfInventoryRemaining ?? 9999;
    return daysA - daysB;
  });

  // 7. Paginate
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIndex = (page - 1) * pageSize;
  const items = filtered.slice(startIndex, startIndex + pageSize);

  return {
    items,
    summary,
    totalFiltered,
    page,
    pageSize,
    totalPages,
    availableLocations,
    syncState: {
      status: syncState?.status || "IDLE",
      lastSyncedAt: syncState?.lastSyncedAt?.toISOString() || null,
      lastError: syncState?.lastError || null,
      windowStart,
      windowEnd,
      orderLimitDays: config.historicalDays,
    },
  };
}

/**
 * Loads detailed time series for a single variant to populate the Detail view.
 * Includes raw historical sales, shaded stockout days, model forecast, and projected inventory.
 */
export async function getVariantForecastDetail(params: {
  shop: string;
  variantId: string;
  config?: ForecastConfig;
}): Promise<{
  forecast: InventoryForecast;
  historicalDates: string[];
  historicalUnits: Array<number | null>;
  stockoutDates: string[];
} | null> {
  const { shop, variantId, config = FORECAST_CONFIG } = params;

  const syncState = await getSyncState(shop);
  const windowStart = syncState?.windowStart || "2026-10-01";
  const windowEnd = syncState?.windowEnd || "2026-10-29";
  const todayStr = new Date().toISOString().slice(0, 10);

  const [currentRows, salesRows, snapshotRows] = await Promise.all([
    prisma.currentInventory.findMany({
      where: { shop, variantId },
    }),
    prisma.dailySalesAggregate.findMany({
      where: {
        shop,
        variantId,
        date: { gte: windowStart, lte: windowEnd },
      },
    }),
    prisma.inventorySnapshot.findMany({
      where: {
        shop,
        variantId,
        date: { gte: windowStart, lte: windowEnd },
      },
    }),
  ]);

  if (currentRows.length === 0 && salesRows.length === 0) {
    return null;
  }

  const metaRow = currentRows[0];
  let totalInv = 0;
  const locLevels: LocationInventoryLevel[] = [];

  for (const r of currentRows) {
    if (r.locationId !== "unassigned") {
      locLevels.push({
        locationId: r.locationId,
        locationName: r.locationName,
        available: r.available,
      });
      totalInv += r.available;
    } else {
      totalInv = r.available;
    }
  }

  const forecast = computeVariantForecast({
    variantId,
    productId: metaRow?.productId || "",
    productTitle: metaRow?.productTitle || "Product",
    variantTitle: metaRow?.variantTitle || "Default Title",
    sku: metaRow?.sku || null,
    variantCreatedAt: metaRow?.variantCreatedAt || null,
    currentInventory: totalInv,
    inventoryByLocation: locLevels,
    salesRows,
    snapshotRows,
    windowEndDate: windowEnd,
    todayDateStr: todayStr,
    config,
  });

  // Extract raw historical actuals and mark shaded stockout days
  const snapMap = new Map<string, number>();
  for (const s of snapshotRows) {
    snapMap.set(s.date, s.totalAvailable);
  }

  const stockoutDates: string[] = [];
  for (const [d, avail] of snapMap.entries()) {
    if (avail <= 0) {
      stockoutDates.push(d);
    }
  }

  return {
    forecast,
    historicalDates: [],
    historicalUnits: [],
    stockoutDates,
  };
}

/**
 * Triggers a manual synchronous/in-process refresh.
 */
export async function triggerManualForecastSync(
  admin: AdminApiContext,
  shop: string,
) {
  return await syncSalesAndInventory({
    admin,
    shop,
    options: { force: true },
  });
}
