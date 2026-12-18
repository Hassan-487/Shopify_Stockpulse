import prisma from "../db.server";

export interface CreateLowStockAlertInput {
  shop: string;
  inventoryItemId: string;
  locationId: string;
  available: number;
  threshold: number;
  productTitle?: string | null;
  variantTitle?: string | null;
  sku?: string | null;
  locationName?: string | null;
}

export async function findActiveAlert(
  shop: string,
  inventoryItemId: string,
  locationId: string,
) {
  return prisma.lowStockAlert.findFirst({
    where: {
      shop,
      inventoryItemId: String(inventoryItemId),
      locationId: String(locationId),
      status: "ACTIVE",
    },
  });
}

// Creates a new ACTIVE low-stock alert record in SQLite.
export async function createLowStockAlert(data: CreateLowStockAlertInput) {
  return prisma.lowStockAlert.create({
    data: {
      shop: data.shop,
      inventoryItemId: String(data.inventoryItemId),
      locationId: String(data.locationId),
      available: data.available,
      threshold: data.threshold,
      status: "ACTIVE",
      isRead: false,
      productTitle: data.productTitle ?? null,
      variantTitle: data.variantTitle ?? null,
      sku: data.sku ?? null,
      locationName: data.locationName ?? null,
    },
  });
}

// Resolves an active alert by marking its status as RESOLVED and setting resolvedAt.
// Scoped to the authenticated shop if provided for multi-tenant isolation.
export async function resolveActiveAlert(alertId: string, shop?: string) {
  if (shop) {
    return prisma.lowStockAlert.updateMany({
      where: { id: alertId, shop },
      data: {
        status: "RESOLVED",
        resolvedAt: new Date(),
      },
    });
  }

  return prisma.lowStockAlert.update({
    where: { id: alertId },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
    },
  });
}

export async function resolveActiveAlertsForLocation(
  shop: string,
  inventoryItemId: string,
  locationId: string,
) {
  return prisma.lowStockAlert.updateMany({
    where: {
      shop,
      inventoryItemId: String(inventoryItemId),
      locationId: String(locationId),
      status: "ACTIVE",
    },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
    },
  });
}

export async function getLowStockAlerts(shop: string) {
  return prisma.lowStockAlert.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
  });
}

// Marks a single alert as read
export async function markAlertAsRead(id: string, shop: string) {
  return prisma.lowStockAlert.updateMany({
    where: { id, shop },
    data: { isRead: true },
  });
}

// Marks a single alert as unread
export async function markAlertAsUnread(id: string, shop: string) {
  return prisma.lowStockAlert.updateMany({
    where: { id, shop },
    data: { isRead: false },
  });
}



// Queries count of active low-stock alerts for the header notification bell badge
export async function getActiveAlertsCount(shop: string): Promise<number> {
  return prisma.lowStockAlert.count({
    where: { shop, status: "ACTIVE" },
  });
}

// Retrieves top recent active alerts to display inside the notification bell popup
export async function getRecentActiveAlerts(shop: string, take: number = 4) {
  return prisma.lowStockAlert.findMany({
    where: { shop, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      productTitle: true,
      variantTitle: true,
      sku: true,
      available: true,
      threshold: true,
      locationName: true,
    },
  });
}


