import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import prisma from "../../db.server";
import {
  buildLowStockEmailHtml,
  buildLowStockEmailText,
  buildLowStockEmailSubject,
} from "./email-template.server";

export {
  buildLowStockEmailHtml,
  buildLowStockEmailText,
  buildLowStockEmailSubject,
};

export interface SendLowStockEmailParams {
  shop: string;
  productTitle?: string | null;
  variantTitle?: string | null;
  sku?: string | null;
  locationName?: string | null;
  available: number;
  threshold: number;
  recipientEmail?: string | null;
}

export interface EmailDispatchResult {
  success: boolean;
  recipient: string;
  subject: string;
  body: string;
  dispatchedAt: Date;
  messageId?: string;
  error?: string;
}

// In-memory audit log for sent notifications (convenient for testing and verification)
const sentNotificationsLog: EmailDispatchResult[] = [];

let cachedTransporter: Transporter | null = null;

/**
 * Creates or retrieves a cached nodemailer SMTP transporter.
 * Supports Gmail App Passwords, custom SMTP servers (SendGrid, Mailgun, AWS SES, etc.)
 */
export function getMailTransporter(): Transporter | null {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS || process.env.SMTP_APP_PASSWORD;

  if (!user || !pass) {
    return null;
  }

  if (cachedTransporter) {
    return cachedTransporter;
  }

  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined;
  const isSecure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === "true"
    : (port === 465 || (!port && !host)); // Default to port 465 SSL for Gmail

  if (host) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port: port || (isSecure ? 465 : 587),
      secure: isSecure,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: process.env.NODE_ENV === "production",
      },
    });
  } else {
    // Default to Gmail service if no custom host is provided
    cachedTransporter = nodemailer.createTransport({
      service: process.env.SMTP_SERVICE || "gmail",
      auth: { user, pass },
    });
  }

  return cachedTransporter;
}

export async function resolveAdminEmail(
  shop: string,
  providedRecipient?: string | null,
): Promise<string> {
  if (providedRecipient && providedRecipient.trim().length > 0) {
    return providedRecipient.trim();
  }

  // Check store-specific alert recipient configured in Settings
  try {
    const settings = await prisma.appSettings.findUnique({
      where: { shop },
      select: { alertEmailRecipient: true },
    });
    if (settings?.alertEmailRecipient && settings.alertEmailRecipient.trim().length > 0) {
      return settings.alertEmailRecipient.trim();
    }
  } catch (settingsErr) {
    console.warn(`[EmailNotification] Could not query appSettings for ${shop}:`, settingsErr);
  }

  const envRecipient =
    process.env.ALERT_EMAIL_RECIPIENT || process.env.ADMIN_EMAIL;
  if (envRecipient && envRecipient.trim().length > 0) {
    return envRecipient.trim();
  }

  try {
    const session = await prisma.session.findFirst({
      where: { shop, email: { not: null } },
      select: { email: true },
    });
    if (session?.email) {
      return session.email;
    }
  } catch (error) {
    console.warn(
      `[EmailNotification] Could not query session email for ${shop}:`,
      error,
    );
  }

  return `admin@${shop}`;
}


export async function sendLowStockNotification(
  params: SendLowStockEmailParams,
): Promise<EmailDispatchResult> {
  const recipient = await resolveAdminEmail(params.shop, params.recipientEmail);
  const subject = buildLowStockEmailSubject({
    productTitle: params.productTitle,
    available: params.available,
  });
  const textBody = buildLowStockEmailText(params);
  const htmlBody = buildLowStockEmailHtml(params);

  const transporter = getMailTransporter();
  const fromAddress =
    process.env.SMTP_FROM ||
    (process.env.SMTP_USER
      ? `"ShopAway Alerts" <${process.env.SMTP_USER}>`
      : `"ShopAway Alerts" <notifications@${params.shop}>`);

  try {
    let messageId: string | undefined;

    if (transporter) {
      console.log(
        `[EmailNotification] Dispatching SMTP email to ${recipient} via ${process.env.SMTP_HOST || "configured SMTP service"}...`,
      );

      const sendInfo = await transporter.sendMail({
        from: fromAddress,
        to: recipient,
        subject,
        text: textBody,
        html: htmlBody,
      });

      messageId = sendInfo.messageId;
      console.log(
        `✅ [EmailNotification] Successfully sent email to ${recipient} (Message ID: ${messageId})`,
      );
    } else {
      console.warn(
        `⚠️ [EmailNotification] SMTP credentials (SMTP_USER & SMTP_PASS) not configured in .env. Falling back to console preview.\n` +
        `To enable real email sending, add SMTP_USER and SMTP_PASS (App Password) to your .env file.\n` +
        `\n📧 =================== LOW-STOCK ADMIN EMAIL PREVIEW ===================\n` +
        `From:    ${fromAddress}\n` +
        `To:      ${recipient}\n` +
        `Subject: ${subject}\n` +
        `---------------------------------------------------------------------------\n` +
        `${textBody}\n` +
        `===========================================================================\n`,
      );
    }

    const result: EmailDispatchResult = {
      success: true,
      recipient,
      subject,
      body: textBody,
      dispatchedAt: new Date(),
      messageId,
    };

    sentNotificationsLog.push(result);
    return result;
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : String(error);
    console.error(
      ` [EmailNotification] Failed to dispatch email for shop ${params.shop}:`,
      error,
    );

    const failureResult: EmailDispatchResult = {
      success: false,
      recipient,
      subject,
      body: textBody,
      dispatchedAt: new Date(),
      error: errorMessage,
    };

    sentNotificationsLog.push(failureResult);
    return failureResult;
  }
}

// Retrieves the recent dispatched notifications log (used for testing and debugging).

export function getSentNotificationsLog(): EmailDispatchResult[] {
  return [...sentNotificationsLog];
}

/**
 * Clears the notification log (used between test runs).
 */
export function clearSentNotificationsLog(): void {
  sentNotificationsLog.length = 0;
}

