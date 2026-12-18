import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";
import { addDaysToDateString } from "./inventory-projection";

export interface BuildSeriesParams {
  variantId: string;
  variantCreatedAt?: string | null; // ISO string or YYYY-MM-DD
  historicalDays?: number;
  windowEndDate: string; // Yesterday in shop timezone (YYYY-MM-DD)
  salesRows: Array<{ date: string; unitsSold: number }>;
  snapshotRows?: Array<{ date: string; totalAvailable: number }>;
  currentInventory: number;
}

export interface VariantDailySeries {
  variantId: string;
  dates: string[];
  series: Array<number | null>; // length historicalDays, oldest to newest
  observedDays: number;
  nonZeroDays: number;
  totalUnitsSold: number;
  stockoutAdjusted: boolean;
  warnings: string[];
}

/**
 * Builds a variant's zero-filled, sanitized daily sales series for the historical window.
 * Properly marks pre-creation days and stockout days as missing (null).
 */
export function buildVariantDailySeries(
  params: BuildSeriesParams,
  config: ForecastConfig = FORECAST_CONFIG,
): VariantDailySeries {
  const historicalDays = params.historicalDays || config.historicalDays;
  const warnings: string[] = [];

  // Generate date array from (windowEndDate - historicalDays + 1) to windowEndDate
  const dates: string[] = [];
  const startOffset = -(historicalDays - 1);
  for (let i = 0; i < historicalDays; i++) {
    dates.push(addDaysToDateString(params.windowEndDate, startOffset + i));
  }

  // Map sales by date
  const salesMap = new Map<string, number>();
  for (const s of params.salesRows) {
    if (s.date && Number.isFinite(s.unitsSold)) {
      salesMap.set(s.date, Math.max(0, Math.floor(s.unitsSold)));
    }
  }

  // Map snapshots by date
  const snapshotMap = new Map<string, number>();
  let hasAnySnapshots = false;
  if (params.snapshotRows && params.snapshotRows.length > 0) {
    hasAnySnapshots = true;
    for (const snap of params.snapshotRows) {
      if (snap.date && Number.isFinite(snap.totalAvailable)) {
        snapshotMap.set(snap.date, snap.totalAvailable);
      }
    }
  }

  // Parse variant createdAt date string (YYYY-MM-DD)
  let variantCreatedDateStr: string | null = null;
  if (params.variantCreatedAt) {
    try {
      const d = new Date(params.variantCreatedAt);
      if (!isNaN(d.getTime())) {
        variantCreatedDateStr = d.toISOString().slice(0, 10);
      }
    } catch {
      // ignore invalid date
    }
  }

  const series: Array<number | null> = [];
  let observedDays = 0;
  let nonZeroDays = 0;
  let totalUnitsSold = 0;
  let stockoutAdjusted = true;

  for (const date of dates) {
    // 1. Check if day is before variant existed
    if (variantCreatedDateStr && date < variantCreatedDateStr) {
      series.push(null);
      continue;
    }

    // 2. Check if variant was stocked out on this day
    if (snapshotMap.has(date)) {
      const available = snapshotMap.get(date)!;
      if (available <= 0) {
        // Stockout day: zero sales is not evidence of zero demand
        series.push(null);
        continue;
      }
    } else {
      // Snapshot does not exist for this day: treat as observed, but flag stockoutAdjusted as false
      stockoutAdjusted = false;
    }

    // 3. Observed day: sales unit or 0 (real zero demand)
    const units = salesMap.get(date) ?? 0;
    const sanitizedUnits = Math.max(0, Math.floor(units));

    series.push(sanitizedUnits);
    observedDays++;
    totalUnitsSold += sanitizedUnits;
    if (sanitizedUnits > 0) {
      nonZeroDays++;
    }
  }

  // Warnings
  if (params.currentInventory <= 0) {
    warnings.push("OUT_OF_STOCK_DEMAND_MAY_BE_UNDERSTATED");
  }

  if (!stockoutAdjusted) {
    warnings.push("HISTORICAL_STOCKOUT_DATA_INCOMPLETE");
  }

  return {
    variantId: params.variantId,
    dates,
    series,
    observedDays,
    nonZeroDays,
    totalUnitsSold,
    stockoutAdjusted,
    warnings,
  };
}
