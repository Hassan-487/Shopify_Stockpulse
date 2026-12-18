export interface LowStockEmailTemplateParams {
  shop: string;
  productTitle?: string | null;
  variantTitle?: string | null;
  sku?: string | null;
  locationName?: string | null;
  available: number;
  threshold: number;
}

/**
 * Builds the subject line for low-stock notification emails.
 */
export function buildLowStockEmailSubject(
  params: Pick<LowStockEmailTemplateParams, "productTitle" | "available">,
): string {
  const productName = params.productTitle || "Product";
  return `⚠️ Low Stock Alert — [${productName}] (${params.available} remaining)`;
}

/**
 * Builds the plain-text fallback body for low-stock notification emails.
 */
export function buildLowStockEmailText(
  params: LowStockEmailTemplateParams,
): string {
  return [
    `Low Stock Alert for ${params.shop}`,
    `----------------------------------------`,
    `Product:   ${params.productTitle || "—"}`,
    `Variant:   ${params.variantTitle || "—"}`,
    `SKU:       ${params.sku || "—"}`,
    `Location:  ${params.locationName || "—"}`,
    `Available: ${params.available}`,
    `Threshold: ${params.threshold}`,
    `----------------------------------------`,
    `Please restock this item soon to avoid out-of-stock scenarios.`,
  ].join("\n");
}

/**
 * Builds a styled, responsive HTML email alert for merchants.
 */
export function buildLowStockEmailHtml(
  params: LowStockEmailTemplateParams,
): string {
  const productTitle = params.productTitle || "Unknown Product";
  const variantTitle = params.variantTitle || "Default Variant";
  const sku = params.sku || "N/A";
  const locationName = params.locationName || "Default Location";
  const appUrl = process.env.SHOPIFY_APP_URL || `https://${params.shop}/admin/apps`;
  const inventoryUrl = `${appUrl}/app/low-stock`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Low Stock Alert</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f6f6f7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #202223;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f6f6f7; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 580px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e1e3e5;">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #d72c0d 0%, #b82308 100%); padding: 24px 32px; color: #ffffff;">
              <span style="background-color: rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 100px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Attention Required</span>
              <h1 style="margin: 12px 0 4px; font-size: 22px; font-weight: 700; color: #ffffff;">⚠️ Low Stock Alert</h1>
              <p style="margin: 0; font-size: 14px; opacity: 0.9;">Store: <strong>${params.shop}</strong></p>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding: 32px;">
              <p style="margin-top: 0; font-size: 15px; line-height: 1.5; color: #4a4d50;">
                The inventory for <strong>${productTitle}</strong> has dropped below your minimum threshold of <strong>${params.threshold} units</strong>.
              </p>

              <!-- Stock Alert Summary Card -->
              <table width="100%" cellpadding="12" cellspacing="0" style="background-color: #fafbfb; border-radius: 8px; border: 1px solid #e4e5e7; margin: 20px 0;">
                <tr>
                  <td width="35%" style="font-size: 13px; color: #6d7175; font-weight: 600; border-bottom: 1px solid #e4e5e7;">Product</td>
                  <td style="font-size: 14px; color: #202223; font-weight: 600; border-bottom: 1px solid #e4e5e7;">${productTitle}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6d7175; font-weight: 600; border-bottom: 1px solid #e4e5e7;">Variant</td>
                  <td style="font-size: 14px; color: #202223; border-bottom: 1px solid #e4e5e7;">${variantTitle}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6d7175; font-weight: 600; border-bottom: 1px solid #e4e5e7;">SKU</td>
                  <td style="font-size: 14px; color: #202223; font-family: monospace; border-bottom: 1px solid #e4e5e7;">${sku}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6d7175; font-weight: 600; border-bottom: 1px solid #e4e5e7;">Location</td>
                  <td style="font-size: 14px; color: #202223; border-bottom: 1px solid #e4e5e7;">${locationName}</td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6d7175; font-weight: 600; border-bottom: 1px solid #e4e5e7;">Current Available</td>
                  <td style="font-size: 15px; font-weight: 700; color: #d72c0d; border-bottom: 1px solid #e4e5e7;">
                    ${params.available} unit${params.available === 1 ? "" : "s"}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 13px; color: #6d7175; font-weight: 600;">Threshold Limit</td>
                  <td style="font-size: 14px; color: #202223;">${params.threshold} units</td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 28px;">
                <tr>
                  <td align="center">
                    <a href="${inventoryUrl}" style="background-color: #008060; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
                      Manage Low Stock in ShopAway →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f6f6f7; padding: 16px 32px; border-top: 1px solid #e1e3e5; font-size: 12px; color: #6d7175; text-align: center;">
              Automated inventory alert dispatched by <strong>ShopAway</strong> for <strong>${params.shop}</strong>.<br/>
              Timestamp: ${new Date().toUTCString()}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
