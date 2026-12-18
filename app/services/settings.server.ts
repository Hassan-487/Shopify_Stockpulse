import prisma from "../db.server";

export interface StoreSettings {
  id: string;
  shop: string;
  lowStockThreshold: number;
  emailAlertsEnabled: boolean;
  inAppAlertsEnabled: boolean;
  alertEmailRecipient: string | null;
  updatedAt: Date;
  createdAt: Date;
}

/**
 * Retrieves the merchant settings for a given shop.
 * Automatically provisions default settings (threshold: 10, email: true, inApp: true)
 * if no row exists yet.
 */
export async function getAppSettings(shop: string): Promise<StoreSettings> {
  const existing = await prisma.appSettings.findUnique({
    where: { shop },
  });

  if (existing) {
    return existing;
  }

  // Provision default settings record
  return prisma.appSettings.create({
    data: {
      shop,
      lowStockThreshold: 10,
      emailAlertsEnabled: true,
      inAppAlertsEnabled: true,
      alertEmailRecipient: null,
    },
  });
}

/**
 * Updates merchant settings for a given shop.
 */
export async function updateAppSettings(
  shop: string,
  data: {
    lowStockThreshold?: number;
    emailAlertsEnabled?: boolean;
    inAppAlertsEnabled?: boolean;
    alertEmailRecipient?: string | null;
  },
): Promise<StoreSettings> {
  return prisma.appSettings.upsert({
    where: { shop },
    update: {
      ...(data.lowStockThreshold !== undefined && {
        lowStockThreshold: Math.max(1, Math.min(500, data.lowStockThreshold)),
      }),
      ...(data.emailAlertsEnabled !== undefined && {
        emailAlertsEnabled: data.emailAlertsEnabled,
      }),
      ...(data.inAppAlertsEnabled !== undefined && {
        inAppAlertsEnabled: data.inAppAlertsEnabled,
      }),
      ...(data.alertEmailRecipient !== undefined && {
        alertEmailRecipient:
          data.alertEmailRecipient && data.alertEmailRecipient.trim().length > 0
            ? data.alertEmailRecipient.trim()
            : null,
      }),
    },
    create: {
      shop,
      lowStockThreshold: data.lowStockThreshold ?? 10,
      emailAlertsEnabled: data.emailAlertsEnabled ?? true,
      inAppAlertsEnabled: data.inAppAlertsEnabled ?? true,
      alertEmailRecipient: data.alertEmailRecipient?.trim() || null,
    },
  });
}
