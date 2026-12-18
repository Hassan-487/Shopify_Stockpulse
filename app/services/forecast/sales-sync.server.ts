import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../../db.server";
import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";
import { addDaysToDateString } from "./inventory-projection";

export interface SyncDiagnostics {
  cancelledOrdersCount: number;
  testOrdersCount: number;
  deletedVariantOrCustomItemCount: number;
  ordersProcessed: number;
  lineItemsProcessed: number;
  variantsSynced: number;
  durationMs: number;
  shopTimezone: string;
  historicalDays: number;
  fallbackUsed: boolean;
}

export interface RawLineItemNode {
  id: string;
  currentQuantity: number;
  variant?: {
    id: string;
  } | null;
}

export interface RawOrderNode {
  id: string;
  createdAt: string;
  cancelledAt: string | null;
  test: boolean;
  lineItems?: {
    edges?: Array<{
      node: RawLineItemNode;
    }>;
  };
}

export interface SyncOptions {
  force?: boolean;
  config?: ForecastConfig;
  preferPagination?: boolean; // Useful for small stores or local development / tests
}

/**
 * Formats a JavaScript Date to YYYY-MM-DD in the designated IANA timezone.
 */
export function formatInTimeZone(date: Date, timeZone: string): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(date);
  } catch {
    // Fallback if timezone string is unrecognized
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Computes the sync window ending yesterday in the shop timezone.
 * Never includes today because today's sales are incomplete.
 */
export function computeSyncWindow(
  shopTimezone: string,
  historicalDays: number = FORECAST_CONFIG.historicalDays,
  referenceDate: Date = new Date(),
): {
  todayStr: string;
  yesterdayStr: string;
  windowStart: string;
  windowEnd: string;
} {
  const todayStr = formatInTimeZone(referenceDate, shopTimezone);
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const windowStart = addDaysToDateString(yesterdayStr, -(historicalDays - 1));
  const windowEnd = yesterdayStr;

  return { todayStr, yesterdayStr, windowStart, windowEnd };
}

/**
 * Normalizes an order's line items and updates aggregation map.
 * Filters out:
 * - Cancelled orders
 * - Test orders
 * - Custom line items and deleted variants (no variant.id)
 * - Dates outside the historical window
 */
export function normalizeOrderAndAggregate(params: {
  order: RawOrderNode;
  shopTimezone: string;
  windowStart: string;
  windowEnd: string;
  salesAggMap: Map<string, number>; // key: `${variantId}::${date}` => totalUnits
  diagnostics: SyncDiagnostics;
}): void {
  const { order, shopTimezone, windowStart, windowEnd, salesAggMap, diagnostics } = params;

  if (order.cancelledAt !== null) {
    diagnostics.cancelledOrdersCount++;
    return;
  }

  if (order.test) {
    diagnostics.testOrdersCount++;
    return;
  }

  const orderDate = new Date(order.createdAt);
  const localDateStr = formatInTimeZone(orderDate, shopTimezone);

  // Strictly enforce window [windowStart, windowEnd]
  if (localDateStr < windowStart || localDateStr > windowEnd) {
    return;
  }

  diagnostics.ordersProcessed++;

  const lineEdges = order.lineItems?.edges || [];
  for (const edge of lineEdges) {
    const item = edge.node;
    diagnostics.lineItemsProcessed++;

    if (!item.variant?.id) {
      diagnostics.deletedVariantOrCustomItemCount++;
      continue;
    }

    const variantId = item.variant.id;
    // Quantity ordered after order edits (currentQuantity).
    // In V1, returns/refunds are not subtracted (buyer intent), bundles are not decomposed.
    const qty = Math.max(0, Math.floor(item.currentQuantity || 0));
    if (qty <= 0) continue;

    const key = `${variantId}::${localDateStr}`;
    const current = salesAggMap.get(key) || 0;
    salesAggMap.set(key, current + qty);
  }
}

/**
 * Checks if a shop's sales & inventory sync is stale.
 */
export async function isSyncStale(
  shop: string,
  minIntervalMinutes: number = FORECAST_CONFIG.sync.minIntervalMinutes,
): Promise<boolean> {
  const state = await prisma.salesSyncState.findUnique({
    where: { shop },
  });

  if (!state || !state.lastSyncedAt || state.status === "FAILED") {
    return true;
  }

  const elapsedMs = Date.now() - new Date(state.lastSyncedAt).getTime();
  const minIntervalMs = minIntervalMinutes * 60 * 1000;
  return elapsedMs > minIntervalMs;
}

/**
 * Gets the current sales sync state for a shop.
 */
export async function getSyncState(shop: string) {
  return await prisma.salesSyncState.findUnique({
    where: { shop },
  });
}

/**
 * Wrapper for executing Shopify Admin GraphQL queries with retry and backoff on throttling.
 */
export async function executeGraphQLWithRetry<T>(
  admin: AdminApiContext,
  query: string,
  variables: Record<string, unknown> = {},
  maxRetries = 3,
): Promise<T> {
  let attempt = 0;
  let delay = 500;

  while (attempt < maxRetries) {
    try {
      const response = await admin.graphql(query, { variables });
      const json = (await response.json()) as any;

      if (json.errors && json.errors.length > 0) {
        const isThrottled = json.errors.some(
          (e: any) =>
            e.extensions?.code === "THROTTLED" ||
            e.message?.toLowerCase().includes("throttled"),
        );

        if (isThrottled && attempt < maxRetries - 1) {
          await new Promise((res) => setTimeout(res, delay));
          delay *= 2;
          attempt++;
          continue;
        }

        throw new Error(
          `GraphQL errors: ${json.errors.map((e: any) => e.message).join(", ")}`,
        );
      }

      return json as T;
    } catch (err: any) {
      if (attempt < maxRetries - 1 && err.message?.toLowerCase().includes("throttled")) {
        await new Promise((res) => setTimeout(res, delay));
        delay *= 2;
        attempt++;
        continue;
      }
      throw err;
    }
  }

  throw new Error("Maximum retry attempts exceeded for GraphQL query.");
}

/**
 * Fetches the shop's IANA timezone.
 */
export async function fetchShopTimezone(
  admin: AdminApiContext,
): Promise<string> {
  try {
    const res = await executeGraphQLWithRetry<{
      data?: { shop?: { ianaTimezone?: string } };
    }>(
      admin,
      `#graphql
      query GetShopTimezone {
        shop {
          ianaTimezone
        }
      }`,
    );

    return res.data?.shop?.ianaTimezone || "UTC";
  } catch (err) {
    console.warn("[SalesSync] Failed to fetch shop timezone, defaulting to UTC:", err);
    return "UTC";
  }
}

/**
 * Fetches orders within the historical window using cursor pagination.
 * Robust fallback ensuring pageInfo.hasNextPage and endCursor are respected.
 */
export async function fetchOrdersPaginated(params: {
  admin: AdminApiContext;
  shopTimezone: string;
  windowStart: string;
  windowEnd: string;
  salesAggMap: Map<string, number>;
  diagnostics: SyncDiagnostics;
}): Promise<void> {
  const { admin, shopTimezone, windowStart, windowEnd, salesAggMap, diagnostics } = params;

  // Search query in Shopify Admin: createdAt from windowStart 00:00:00 to windowEnd 23:59:59
  // We query with a slight buffer (1 day before windowStart to 1 day after windowEnd)
  // to ensure local midnight time-shift coverage, then normalizeOrderAndAggregate filters precisely.
  const queryWindowStart = addDaysToDateString(windowStart, -1);
  const queryWindowEnd = addDaysToDateString(windowEnd, 1);
  const shopifyQuery = `created_at:>=${queryWindowStart}T00:00:00Z AND created_at:<=${queryWindowEnd}T23:59:59Z`;

  let hasNextPage = true;
  let cursor: string | null = null;
  const pageSize = 100;

  while (hasNextPage) {
    const response: GraphQLOrdersSyncResponse =
      await executeGraphQLWithRetry<GraphQLOrdersSyncResponse>(
      admin,
      `#graphql
      query GetOrdersSync($first: Int!, $after: String, $query: String) {
        orders(first: $first, after: $after, query: $query) {
          pageInfo {
            hasNextPage
            endCursor
          }
          edges {
            node {
              id
              createdAt
              cancelledAt
              test
              lineItems(first: 50) {
                edges {
                  node {
                    id
                    currentQuantity
                    variant {
                      id
                    }
                  }
                }
              }
            }
          }
        }
      }`,
      {
        first: pageSize,
        after: cursor,
        query: shopifyQuery,
      },
    );

    const ordersData = response.data?.orders;
    if (!ordersData) break;

    for (const edge of ordersData.edges || []) {
      normalizeOrderAndAggregate({
        order: edge.node,
        shopTimezone,
        windowStart,
        windowEnd,
        salesAggMap,
        diagnostics,
      });
    }

    hasNextPage = ordersData.pageInfo.hasNextPage;
    cursor = ordersData.pageInfo.endCursor;
  }
}

interface GraphQLOrdersSyncResponse {
  data?: {
    orders?: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{ node: RawOrderNode }>;
    };
  };
}

interface GraphQLVariantsSyncResponse {
  data?: {
    productVariants?: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{
        node: {
          id: string;
          title: string;
          createdAt: string;
          sku?: string | null;
          product?: {
            id: string;
            title: string;
          } | null;
          inventoryItem?: {
            id: string;
            inventoryLevels?: {
              edges?: Array<{
                node: {
                  id: string;
                  location?: {
                    id: string;
                    name: string;
                  } | null;
                  quantities?: Array<{
                    name: string;
                    quantity: number;
                  }> | null;
                };
              }>;
            } | null;
          } | null;
        };
      }>;
    };
  };
}

export interface VariantInventoryRecord {
  variantId: string;
  variantTitle: string;
  sku: string | null;
  createdAt: string;
  productId: string;
  productTitle: string;
  totalAvailable: number;
  locationLevels: Array<{
    locationId: string;
    locationName: string;
    available: number;
  }>;
}

/**
 * Fetches variants, their createdAt, inventory items, and inventory levels with available quantity per location.
 */
export async function fetchVariantsAndInventoryLevels(
  admin: AdminApiContext,
): Promise<VariantInventoryRecord[]> {
  const records: VariantInventoryRecord[] = [];
  let hasNextPage = true;
  let cursor: string | null = null;
  const pageSize = 100;

  while (hasNextPage) {
    const res: GraphQLVariantsSyncResponse =
      await executeGraphQLWithRetry<GraphQLVariantsSyncResponse>(
      admin,
      `#graphql
      query GetVariantsAndInventoryLevels($first: Int!, $after: String) {
        productVariants(first: $first, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          edges {
            node {
              id
              title
              createdAt
              sku
              product {
                id
                title
              }
              inventoryItem {
                id
                inventoryLevels(first: 50) {
                  edges {
                    node {
                      id
                      location {
                        id
                        name
                      }
                      quantities(names: ["available"]) {
                        name
                        quantity
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }`,
      {
        first: pageSize,
        after: cursor,
      },
    );

    const variantsData = res.data?.productVariants;
    if (!variantsData) break;

    for (const edge of variantsData.edges || []) {
      const v = edge.node;
      const locationLevels: Array<{
        locationId: string;
        locationName: string;
        available: number;
      }> = [];

      let totalAvailable = 0;
      const levelEdges = v.inventoryItem?.inventoryLevels?.edges || [];

      for (const lEdge of levelEdges) {
        const lNode = lEdge.node;
        if (!lNode.location?.id) continue;

        // Use available quantity, not on-hand, so committed units are not double counted
        const availObj = lNode.quantities?.find(
          (q: { name: string; quantity: number }) => q.name === "available",
        );
        const available = availObj ? Math.floor(availObj.quantity) : 0;

        locationLevels.push({
          locationId: lNode.location.id,
          locationName: lNode.location.name,
          available,
        });

        totalAvailable += available;
      }

      records.push({
        variantId: v.id,
        variantTitle: v.title,
        sku: v.sku ?? null,
        createdAt: v.createdAt,
        productId: v.product?.id || "",
        productTitle: v.product?.title || "Unknown Product",
        totalAvailable: Math.max(0, totalAvailable),
        locationLevels,
      });
    }

    hasNextPage = variantsData.pageInfo.hasNextPage;
    cursor = variantsData.pageInfo.endCursor;
  }

  return records;
}

/**
 * Core synchronization pipeline:
 * 1. Checks lock in SalesSyncState.
 * 2. Determines timezone and complete historical day window.
 * 3. Fetches orders and aggregates daily units by variant and date.
 * 4. Fetches variants and inventory levels per location.
 * 5. Replaces aggregate rows for the window in a single idempotent transaction.
 * 6. Updates CurrentInventory, today's InventorySnapshot, and purges snapshots older than snapshotRetentionDays.
 * 7. Releases lock and records execution diagnostics.
 */
export async function syncSalesAndInventory(params: {
  admin: AdminApiContext;
  shop: string;
  options?: SyncOptions;
}): Promise<{
  success: boolean;
  diagnostics?: SyncDiagnostics;
  error?: string;
  status: string;
}> {
  const { admin, shop, options } = params;
  const config = options?.config || FORECAST_CONFIG;
  const startTime = Date.now();

  // 1. Guard with lock in SalesSyncState
  const existingState = await prisma.salesSyncState.findUnique({
    where: { shop },
  });

  if (existingState?.status === "RUNNING") {
    // If running for under 10 minutes, do not start concurrent sync
    const isRecent =
      existingState.lastSyncedAt &&
      Date.now() - new Date(existingState.lastSyncedAt).getTime() < 10 * 60 * 1000;
    if (isRecent && !options?.force) {
      return {
        success: false,
        status: "RUNNING",
        error: "A synchronization is already running for this store.",
      };
    }
  }

  // Acquire lock
  await prisma.salesSyncState.upsert({
    where: { shop },
    update: {
      status: "RUNNING",
      lastError: null,
    },
    create: {
      shop,
      status: "RUNNING",
      lastError: null,
    },
  });

  try {
    // 2. Fetch shop timezone and window
    const shopTimezone = await fetchShopTimezone(admin);
    const { todayStr, windowStart, windowEnd } = computeSyncWindow(
      shopTimezone,
      config.historicalDays,
    );

    const diagnostics: SyncDiagnostics = {
      cancelledOrdersCount: 0,
      testOrdersCount: 0,
      deletedVariantOrCustomItemCount: 0,
      ordersProcessed: 0,
      lineItemsProcessed: 0,
      variantsSynced: 0,
      durationMs: 0,
      shopTimezone,
      historicalDays: config.historicalDays,
      fallbackUsed: true,
    };

    // 3. Fetch orders and build sales aggregates
    const salesAggMap = new Map<string, number>(); // `${variantId}::${date}` -> units
    await fetchOrdersPaginated({
      admin,
      shopTimezone,
      windowStart,
      windowEnd,
      salesAggMap,
      diagnostics,
    });

    // 4. Fetch variants and current inventory levels
    const variantRecords = await fetchVariantsAndInventoryLevels(admin);
    diagnostics.variantsSynced = variantRecords.length;

    // Prepare DailySalesAggregate records
    const salesRowsToInsert: Array<{
      shop: string;
      variantId: string;
      date: string;
      unitsSold: number;
    }> = [];

    for (const [key, unitsSold] of salesAggMap.entries()) {
      const [variantId, date] = key.split("::");
      salesRowsToInsert.push({
        shop,
        variantId,
        date,
        unitsSold,
      });
    }

    // Prepare CurrentInventory records
    const currentInventoryRowsToInsert: Array<{
      shop: string;
      variantId: string;
      locationId: string;
      locationName: string;
      available: number;
      productId: string;
      productTitle: string;
      variantTitle: string;
      sku: string | null;
      variantCreatedAt: string;
    }> = [];

    for (const v of variantRecords) {
      if (v.locationLevels.length === 0) {
        currentInventoryRowsToInsert.push({
          shop,
          variantId: v.variantId,
          locationId: "unassigned",
          locationName: "All Locations",
          available: v.totalAvailable || 0,
          productId: v.productId,
          productTitle: v.productTitle,
          variantTitle: v.variantTitle,
          sku: v.sku,
          variantCreatedAt: v.createdAt,
        });
      } else {
        for (const loc of v.locationLevels) {
          currentInventoryRowsToInsert.push({
            shop,
            variantId: v.variantId,
            locationId: loc.locationId,
            locationName: loc.locationName,
            available: loc.available,
            productId: v.productId,
            productTitle: v.productTitle,
            variantTitle: v.variantTitle,
            sku: v.sku,
            variantCreatedAt: v.createdAt,
          });
        }
      }
    }

    // 5. Replace aggregates in a single idempotent transaction
    await prisma.$transaction(async (tx) => {
      // a. Delete existing daily sales aggregates inside the window
      await tx.dailySalesAggregate.deleteMany({
        where: {
          shop,
          date: {
            gte: windowStart,
            lte: windowEnd,
          },
        },
      });

      // b. Insert newly aggregated rows
      if (salesRowsToInsert.length > 0) {
        await tx.dailySalesAggregate.createMany({
          data: salesRowsToInsert,
        });
      }

      // c. Replace CurrentInventory rows
      await tx.currentInventory.deleteMany({
        where: { shop },
      });

      if (currentInventoryRowsToInsert.length > 0) {
        await tx.currentInventory.createMany({
          data: currentInventoryRowsToInsert,
        });
      }
    });

    // 6. Upsert today's inventory snapshots per variant
    for (const v of variantRecords) {
      await prisma.inventorySnapshot.upsert({
        where: {
          shop_variantId_date: {
            shop,
            variantId: v.variantId,
            date: todayStr,
          },
        },
        update: {
          totalAvailable: v.totalAvailable,
        },
        create: {
          shop,
          variantId: v.variantId,
          date: todayStr,
          totalAvailable: v.totalAvailable,
        },
      });
    }

    // 7. Purge snapshots older than retention days
    const retentionCutoff = addDaysToDateString(
      todayStr,
      -config.sync.snapshotRetentionDays,
    );
    await prisma.inventorySnapshot.deleteMany({
      where: {
        shop,
        date: {
          lt: retentionCutoff,
        },
      },
    });

    diagnostics.durationMs = Date.now() - startTime;

    // 8. Update SalesSyncState to IDLE
    await prisma.salesSyncState.upsert({
      where: { shop },
      update: {
        status: "IDLE",
        lastSyncedAt: new Date(),
        lastError: null,
        windowStart,
        windowEnd,
        diagnosticsJson: JSON.stringify(diagnostics),
      },
      create: {
        shop,
        status: "IDLE",
        lastSyncedAt: new Date(),
        lastError: null,
        windowStart,
        windowEnd,
        diagnosticsJson: JSON.stringify(diagnostics),
      },
    });

    return {
      success: true,
      status: "IDLE",
      diagnostics,
    };
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`[SalesSync] Sync failed for shop ${shop}:`, err);

    await prisma.salesSyncState.upsert({
      where: { shop },
      update: {
        status: "FAILED",
        lastError: errorMsg,
      },
      create: {
        shop,
        status: "FAILED",
        lastError: errorMsg,
      },
    });

    return {
      success: false,
      status: "FAILED",
      error: errorMsg,
    };
  }
}
