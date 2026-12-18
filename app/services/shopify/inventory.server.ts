import { randomUUID } from "node:crypto";
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import { unauthenticated } from "../../shopify.server";
import prisma from "../../db.server";
import {
  findActiveAlert,
  createLowStockAlert,
  resolveActiveAlert,
} from "../low-stock.server";
import { sendLowStockNotification } from "../notifications/email.server";



export const LOW_STOCK_THRESHOLD = 10;

export interface InventoryLevelWebhookPayload {
  inventory_item_id?: number | string;
  location_id?: number | string;
  available?: number | null;
  updated_at?: string;
  admin_graphql_api_id?: string;
}

export interface InventoryLevelCheckParams {
  inventoryItemId: number | string;
  locationId: number | string;
  available: number | null;
  shop: string;
  admin?: AdminApiContext;
}

export interface ItemEnrichmentDetails {
  productTitle: string | null;
  variantTitle: string | null;
  sku: string | null;
  locationName: string | null;
}

interface GraphQLInventoryItemEnrichmentResponse {
  data?: {
    inventoryItem?: {
      id: string;
      sku: string | null;
      variant?: {
        id: string;
        title: string;
        product?: {
          id: string;
          title: string;
        } | null;
      } | null;
    } | null;
    location?: {
      id: string;
      name: string;
    } | null;
  };
}

export async function getItemEnrichmentDetails(
  admin: AdminApiContext,
  inventoryItemId: string | number,
  locationId: string | number,
): Promise<ItemEnrichmentDetails> {
  const itemGid = String(inventoryItemId).startsWith(
    "gid://shopify/InventoryItem/",
  )
    ? String(inventoryItemId)
    : `gid://shopify/InventoryItem/${inventoryItemId}`;

  const locationGid = String(locationId).startsWith("gid://shopify/Location/")
    ? String(locationId)
    : `gid://shopify/Location/${locationId}`;

  try {
    const response = await admin.graphql(
      `#graphql
      query GetItemEnrichmentDetails($inventoryItemId: ID!, $locationId: ID!) {
        inventoryItem(id: $inventoryItemId) {
          id
          sku
          variant {
            id
            title
            product {
              id
              title
            }
          }
        }
        location(id: $locationId) {
          id
          name
        }
      }`,
      {
        variables: {
          inventoryItemId: itemGid,
          locationId: locationGid,
        },
      },
    );

    const json =
      (await response.json()) as GraphQLInventoryItemEnrichmentResponse;
    const invItem = json.data?.inventoryItem;
    const loc = json.data?.location;

    return {
      productTitle: invItem?.variant?.product?.title ?? null,
      variantTitle: invItem?.variant?.title ?? null,
      sku: invItem?.sku ?? null,
      locationName: loc?.name ?? null,
    };
  } catch (error) {
    console.error(
      `[InventoryService] Error querying Shopify GraphQL for item details (Item: ${itemGid}, Location: ${locationGid}):`,
      error,
    );
    return {
      productTitle: null,
      variantTitle: null,
      sku: null,
      locationName: null,
    };
  }
}

// Checks whether an inventory available quantity is below the threshold.

export function isLowStock(
  available: number | null | undefined,
  threshold: number = LOW_STOCK_THRESHOLD,
): boolean {
  if (available === null || available === undefined) {
    return false;
  }
  return available < threshold;
}

// Coordinates inventory level update processing and low-stock evaluation.

export async function handleInventoryLevelUpdate({
  inventoryItemId,
  locationId,
  available,
  shop,
  admin,
}: InventoryLevelCheckParams): Promise<void> {
  const strItemId = String(inventoryItemId);
  const strLocationId = String(locationId);


  if (available === null || available === undefined) {
    console.log(
      `[InventoryService] Available quantity is untracked/null for Item: ${strItemId}. Ignoring.`,
    );
    return;
  }

  // Load merchant configured threshold and email preferences (with safe fallbacks)
  let activeThreshold = LOW_STOCK_THRESHOLD;
  let emailAlertsEnabled = true;
  try {
    const settings = await prisma.appSettings.findUnique({ where: { shop } });
    if (settings) {
      activeThreshold = settings.lowStockThreshold;
      emailAlertsEnabled = settings.emailAlertsEnabled;
    }
  } catch (settingsErr) {
    console.warn(
      `[InventoryService] Could not load appSettings for ${shop}, using default threshold:`,
      settingsErr,
    );
  }

  // Evaluate low-stock threshold state
  if (isLowStock(available, activeThreshold)) {
    // Check if an ACTIVE alert already exists for this shop + item + location
    const existingActiveAlert = await findActiveAlert(
      shop,
      strItemId,
      strLocationId,
    );

    if (existingActiveAlert) {
      // Idempotent: alert already active, do not create duplicate alert record or spam notification
      if (existingActiveAlert.available !== available) {
        await prisma.lowStockAlert.updateMany({
          where: { id: existingActiveAlert.id, shop },
          data: { available },
        });
        console.log(
          `[InventoryService] Active alert exists for Item: ${strItemId} at Location: ${strLocationId}. Updated available snapshot from ${existingActiveAlert.available} to ${available}. (Duplicate alert & email prevented)`,
        );
      } else {
        console.log(
          `[InventoryService] Active alert already exists for Item: ${strItemId} at Location: ${strLocationId} (Available: ${available}). No new alert created.`,
        );
      }
      return;
    }

    // No active alert: transition to LOW_STOCK state and persist alert
    console.log(
      `[InventoryService] Low stock threshold breached! Creating active alert for Item: ${strItemId} | Location: ${strLocationId} | Available: ${available} | Threshold: ${activeThreshold}`,
    );

    // Attempt to fetch GraphQL enrichment details if admin context is available
    let adminContext = admin;
    if (!adminContext) {
      try {
        const unauth = await unauthenticated.admin(shop);
        adminContext = unauth.admin;
      } catch {
        console.log(
          `[InventoryService] Unauthenticated admin session not available for shop ${shop}. Proceeding without GraphQL enrichment.`,
        );
      }
    }

    let enrichment: ItemEnrichmentDetails = {
      productTitle: null,
      variantTitle: null,
      sku: null,
      locationName: null,
    };

    if (adminContext) {
      console.log(
        `[InventoryService] Querying Shopify Admin GraphQL to retrieve details for Item: ${strItemId}...`,
      );
      enrichment = await getItemEnrichmentDetails(
        adminContext,
        strItemId,
        strLocationId,
      );
      console.log(
        `[InventoryService] Enriched details -> Product: "${enrichment.productTitle ?? "N/A"}" | Variant: "${enrichment.variantTitle ?? "N/A"}" | SKU: "${enrichment.sku ?? "N/A"}" | Location: "${enrichment.locationName ?? "N/A"}"`,
      );
    }

    const newAlert = await createLowStockAlert({
      shop,
      inventoryItemId: strItemId,
      locationId: strLocationId,
      available,
      threshold: activeThreshold,
      productTitle: enrichment.productTitle,
      variantTitle: enrichment.variantTitle,
      sku: enrichment.sku,
      locationName: enrichment.locationName,
    });

    console.log(
      `[InventoryService] Successfully created LowStockAlert record with ID: ${newAlert.id}`,
    );

    // Dispatch admin notification email for NEW low stock alert (if enabled)
    if (emailAlertsEnabled) {
      try {
        await sendLowStockNotification({
          shop,
          productTitle: enrichment.productTitle,
          variantTitle: enrichment.variantTitle,
          sku: enrichment.sku,
          locationName: enrichment.locationName,
          available,
          threshold: activeThreshold,
        });
      } catch (emailErr) {
        console.error(
          `[InventoryService] Failed to dispatch admin email for alert ${newAlert.id}:`,
          emailErr,
        );
      }
    } else {
      console.log(
        `[InventoryService] Email alerts disabled for shop ${shop} in settings. Skipped email dispatch.`,
      );
    }
  } else {
    // Inventory is healthy (available >= threshold)
    // Check if an ACTIVE alert exists that should now be resolved
    const existingActiveAlert = await findActiveAlert(
      shop,
      strItemId,
      strLocationId,
    );

    if (existingActiveAlert) {
      console.log(
        `[InventoryService] Inventory recovered! Resolving active alert ID: ${existingActiveAlert.id} for Item: ${strItemId} (Available: ${available} >= Threshold: ${activeThreshold})`,
      );
      await resolveActiveAlert(existingActiveAlert.id, shop);
    } else {
      console.log(
        `[InventoryService] Inventory level healthy (Available: ${available} >= Threshold: ${activeThreshold}). No active alerts to resolve.`,
      );
    }
  }
}

export interface InventoryChangeItem {
  inventoryItemId: string;
  locationId: string;
  delta: number;
  currentQuantity?: number | null;
}

export interface AdjustInventoryParams {
  shop?: string;
  changes: InventoryChangeItem[];
  reason?: string;
  name?: string;
  referenceDocumentUri?: string;
}

export interface AdjustInventoryUserError {
  field?: string[];
  message: string;
  code?: string;
}

export interface AdjustInventoryResult {
  success: boolean;
  errors?: string[];
  userErrors?: AdjustInventoryUserError[];
  adjustedChanges?: Array<{
    name: string;
    delta: number;
    quantityAfterChange?: number | null;
    inventoryItemId?: string;
    locationId?: string;
  }>;
}

export async function adjustInventoryQuantities(
  admin: AdminApiContext,
  params: AdjustInventoryParams,
): Promise<AdjustInventoryResult> {
  const {
    shop,
    changes,
    reason = "correction",
    name = "available",
    referenceDocumentUri,
  } = params;

  // Filter out changes where delta === 0 or missing IDs
  const validChanges = changes.filter(
    (c) => c.inventoryItemId && c.locationId && Math.round(c.delta) !== 0,
  );

  if (validChanges.length === 0) {
    return {
      success: false,
      errors: ["No valid non-zero quantity changes provided."],
    };
  }

  // Format IDs as Shopify GIDs
  const formattedChanges = validChanges.map((c) => {
    const rawItemId = String(c.inventoryItemId).trim();
    const invItemGid = rawItemId.startsWith("gid://shopify/InventoryItem/")
      ? rawItemId
      : `gid://shopify/InventoryItem/${rawItemId.split("/").pop()}`;

    const rawLocId = String(c.locationId).trim();
    const locGid = rawLocId.startsWith("gid://shopify/Location/")
      ? rawLocId
      : `gid://shopify/Location/${rawLocId.split("/").pop()}`;

    return {
      inventoryItemId: invItemGid,
      locationId: locGid,
      delta: Math.round(c.delta),
      changeFromQuantity:
        typeof c.currentQuantity === "number" ? c.currentQuantity : null,
    };
  });

  const idempotencyKey = randomUUID();

  interface GraphQLAdjustResponse {
    data?: {
      inventoryAdjustQuantities?: {
        inventoryAdjustmentGroup?: {
          id: string;
          reason: string;
          changes?: Array<{
            name: string;
            delta: number;
            quantityAfterChange?: number | null;
            item?: { id: string } | null;
            location?: { id: string; name?: string | null } | null;
          }>;
        } | null;
        userErrors?: Array<{
          field?: string[];
          message: string;
          code?: string;
        }>;
      } | null;
    };
    errors?: Array<{ message: string }>;
  }

  try {
    // Attempt mutation with @idempotent directive
    let response = await admin.graphql(
      `#graphql
      mutation AdjustInventoryQuantities(
        $input: InventoryAdjustQuantitiesInput!
        $idempotencyKey: String!
      ) {
        inventoryAdjustQuantities(input: $input) @idempotent(key: $idempotencyKey) {
          inventoryAdjustmentGroup {
            id
            reason
            changes {
              name
              delta
              quantityAfterChange
              item {
                id
              }
              location {
                id
                name
              }
            }
          }
          userErrors {
            field
            message
            code
          }
        }
      }`,
      {
        variables: {
          input: {
            reason,
            name,
            referenceDocumentUri: referenceDocumentUri || undefined,
            changes: formattedChanges,
          },
          idempotencyKey,
        },
      },
    );

    let json = (await response.json()) as GraphQLAdjustResponse;

    // If @idempotent directive fails or is not recognized in certain environments, fallback without directive
    if (
      json.errors &&
      json.errors.some((e) => e.message?.toLowerCase().includes("idempotent"))
    ) {
      console.warn("[InventoryService] Retrying mutation without @idempotent directive...");
      response = await admin.graphql(
        `#graphql
        mutation AdjustInventoryQuantitiesWithoutDirective(
          $input: InventoryAdjustQuantitiesInput!
        ) {
          inventoryAdjustQuantities(input: $input) {
            inventoryAdjustmentGroup {
              id
              reason
              changes {
                name
                delta
                quantityAfterChange
                item {
                  id
                }
                location {
                  id
                  name
                }
              }
            }
            userErrors {
              field
              message
              code
            }
          }
        }`,
        {
          variables: {
            input: {
              reason,
              name,
              referenceDocumentUri: referenceDocumentUri || undefined,
              changes: formattedChanges,
            },
          },
        },
      );
      json = (await response.json()) as GraphQLAdjustResponse;
    }

    // Check for GraphQL-level errors (e.g. access scope required)
    if (json.errors && json.errors.length > 0) {
      const errorMsgs = json.errors.map((e) => e.message);
      const isScopeError = errorMsgs.some(
        (m) =>
          m.includes("Access denied") ||
          m.includes("write_inventory") ||
          m.includes("access scope"),
      );

      return {
        success: false,
        errors: isScopeError
          ? [
              "Access denied: write_inventory permission required. Please ensure the store has approved the updated app permissions.",
            ]
          : errorMsgs,
      };
    }

    const payload = json.data?.inventoryAdjustQuantities;
    const userErrors = payload?.userErrors || [];

    if (userErrors.length > 0) {
      return {
        success: false,
        userErrors,
        errors: userErrors.map((ue) => ue.message),
      };
    }

    const changesResult =
      payload?.inventoryAdjustmentGroup?.changes?.map((ch) => ({
        name: ch.name,
        delta: ch.delta,
        quantityAfterChange: ch.quantityAfterChange,
        inventoryItemId: ch.item?.id,
        locationId: ch.location?.id,
      })) || [];

    // If shop is provided, update local low stock alert status for affected items
    if (shop && changesResult.length > 0) {
      for (const ch of changesResult) {
        if (
          ch.inventoryItemId &&
          ch.locationId &&
          typeof ch.quantityAfterChange === "number"
        ) {
          try {
            await handleInventoryLevelUpdate({
              shop,
              admin,
              inventoryItemId: ch.inventoryItemId,
              locationId: ch.locationId,
              available: ch.quantityAfterChange,
            });
          } catch (syncErr) {
            console.warn(
              "[InventoryService] Failed to sync low stock alert after adjustment:",
              syncErr,
            );
          }
        }
      }
    }

    return {
      success: true,
      adjustedChanges: changesResult,
    };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : "Failed to adjust inventory quantities.";
    console.error("[InventoryService] Error adjusting inventory:", err);
    return {
      success: false,
      errors: [errorMsg],
    };
  }
}

export interface StoreLocation {
  id: string;
  name: string;
  isActive: boolean;
}

export async function getStoreLocations(
  admin: AdminApiContext,
): Promise<StoreLocation[]> {
  try {
    const response = await admin.graphql(
      `#graphql
      query GetStoreLocations {
        locations(first: 50, includeInactive: false, includeLegacy: true) {
          edges {
            node {
              id
              name
              isActive
            }
          }
        }
      }`,
    );

    const json = await response.json();
    return (
      json?.data?.locations?.edges?.map(
        (edge: { node: { id: string; name: string; isActive?: boolean } }) => ({
          id: edge.node.id,
          name: edge.node.name,
          isActive: edge.node.isActive ?? true,
        }),
      ) || []
    );
  } catch (err) {
    console.error("[InventoryService] Failed to query store locations:", err);
    return [];
  }
}

