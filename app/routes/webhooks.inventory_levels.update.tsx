import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  handleInventoryLevelUpdate,
  type InventoryLevelWebhookPayload,
} from "../services/shopify/inventory.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const startTime = Date.now();

  try {
    const { payload, shop, admin } = await authenticate.webhook(request);

    const data = payload as InventoryLevelWebhookPayload;
    const rawItemId = data.inventory_item_id;
    const rawLocationId = data.location_id;
    const available = data.available ?? null;

    if (
      rawItemId === undefined ||
      rawItemId === null ||
      String(rawItemId).trim() === ""
    ) {
      console.warn(
        `[Webhook] Payload missing inventory_item_id for shop: ${shop}. Skipping.`,
      );
      return new Response();
    }

    if (
      rawLocationId === undefined ||
      rawLocationId === null ||
      String(rawLocationId).trim() === ""
    ) {
      console.warn(
        `[Webhook] Payload missing location_id for shop: ${shop}. Skipping.`,
      );
      return new Response();
    }

    //  Missing or untracked available quantity
    if (available === null || available === undefined) {
      console.log(
        `[Webhook] Available quantity is null/untracked for item: ${rawItemId}. Ignoring.`,
      );
      return new Response();
    }

    // Coordinate the inventory threshold check in the inventory service
    await handleInventoryLevelUpdate({
      inventoryItemId: rawItemId,
      locationId: rawLocationId,
      available,
      shop,
      admin,
    });

    const duration = Date.now() - startTime;
    console.log(`⏱️ [Webhook] Responded 200 OK to Shopify in ${duration}ms`);

    // Shopify expects an immediate 200 OK response
    return new Response();
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(` WEBHOOK ERROR after ${duration}ms:`, error);
    throw error;
  }
};
