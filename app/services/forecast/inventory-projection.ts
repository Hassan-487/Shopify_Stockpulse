import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";
import type { ForecastMethod } from "./forecast-engine";
import type { DataQualityLevel } from "./backtest";

export type ForecastRisk =
  | "OUT_OF_STOCK"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "HEALTHY"
  | "NO_RECENT_DEMAND"
  | "INSUFFICIENT_DATA";

export type ForecastTrend = "INCREASING" | "STABLE" | "DECREASING" | "UNKNOWN";

export interface ProjectedDay {
  date: string;
  demand: number;
  projectedInventory: number;
  projectedInventoryRaw: number;
}

export interface InventoryProjectionResult {
  daysOfInventoryRemaining: number | null;
  predictedStockoutDate: string | null;
  risk: ForecastRisk;
  trend: ForecastTrend;
  forecast: ProjectedDay[];
}

/**
 * Adds days to a YYYY-MM-DD date string.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const parts = dateStr.split("-").map(Number);
  const year = parts[0];
  const monthIndex = parts[1] - 1;
  const day = parts[2];

  const date = new Date(Date.UTC(year, monthIndex, day));
  date.setUTCDate(date.getUTCDate() + days);

  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Calculates trend based on Damped Holt level and trend.
 * For any other method returns UNKNOWN.
 */
export function calculateTrend(
  method: ForecastMethod,
  level: number | null,
  trend: number | null,
  config = FORECAST_CONFIG,
): ForecastTrend {
  if (method !== "DAMPED_HOLT" || level === null || trend === null) {
    return "UNKNOWN";
  }

  const denom = Math.max(level, config.trend.minLevelUnitsPerDay);
  const weeklyChange = (7 * trend) / denom;

  if (weeklyChange > config.trend.weeklyChangeThreshold) {
    return "INCREASING";
  }
  if (weeklyChange < -config.trend.weeklyChangeThreshold) {
    return "DECREASING";
  }
  return "STABLE";
}

/**
 * Projects available inventory forward across the forecast horizon.
 * Computes fractional days remaining, stockout date, risk, and trend.
 */
export function projectInventory(params: {
  currentInventory: number;
  dailyForecast: number[];
  startDateStr: string; // The date of forecast day 1 (tomorrow)
  method: ForecastMethod;
  level: number | null;
  trend: number | null;
  dataQuality: DataQualityLevel;
  config?: ForecastConfig;
}): InventoryProjectionResult {
  const {
    dailyForecast,
    startDateStr,
    method,
    level,
    trend: modelTrend,
    dataQuality,
  } = params;
  const config = params.config || FORECAST_CONFIG;

  const startingInventory = Math.max(0, params.currentInventory);
  const projectionDays = dailyForecast.length;
  const forecast: ProjectedDay[] = [];

  let cumulativeDemand = 0;
  let predictedStockoutDate: string | null = null;
  let stockoutDayIndex: number | null = null;
  let cumulativeBeforeStockout = 0;

  for (let d = 0; d < projectionDays; d++) {
    const demand = Math.max(0, dailyForecast[d] ?? 0);
    const date = addDaysToDateString(startDateStr, d);

    const prevCumulative = cumulativeDemand;
    cumulativeDemand += demand;

    const rawInventory = startingInventory - cumulativeDemand;
    const flooredInventory = Math.max(0, rawInventory);

    forecast.push({
      date,
      demand,
      projectedInventory: flooredInventory,
      projectedInventoryRaw: rawInventory,
    });

    if (rawInventory <= 0 && predictedStockoutDate === null) {
      predictedStockoutDate = date;
      stockoutDayIndex = d;
      cumulativeBeforeStockout = prevCumulative;
    }
  }

  // Calculate fractional days remaining
  let daysOfInventoryRemaining: number | null = null;
  const totalForecastDemand = cumulativeDemand;

  if (startingInventory <= 0) {
    // If inventory is 0 and there is any demand, days remaining is 0
    if (totalForecastDemand > 0) {
      daysOfInventoryRemaining = 0;
    } else {
      daysOfInventoryRemaining = null;
    }
  } else if (stockoutDayIndex !== null) {
    // Inventory runs out during projection
    // days = (d - 1) + (inventory - cumulative_(d-1)) / forecast_d
    const dayDemand = forecast[stockoutDayIndex].demand;
    if (dayDemand > 0) {
      const fractionalPart =
        (startingInventory - cumulativeBeforeStockout) / dayDemand;
      daysOfInventoryRemaining = stockoutDayIndex + fractionalPart;
    } else {
      daysOfInventoryRemaining = stockoutDayIndex;
    }
  } else {
    // Inventory lasts past projectionDays
    const lastRate = dailyForecast[dailyForecast.length - 1] ?? 0;
    if (lastRate > 0) {
      const remainingInv = startingInventory - cumulativeDemand;
      daysOfInventoryRemaining = projectionDays + remainingInv / lastRate;
    } else {
      // Demand is zero; does not run out
      daysOfInventoryRemaining = null;
    }
  }

  // Sanitize daysOfInventoryRemaining: never return Infinity or NaN
  if (
    daysOfInventoryRemaining !== null &&
    (!Number.isFinite(daysOfInventoryRemaining) || daysOfInventoryRemaining < 0)
  ) {
    daysOfInventoryRemaining = null;
  }

  // Risk Classification
  let risk: ForecastRisk;

  if (method === "NONE") {
    risk = "NO_RECENT_DEMAND";
  } else if (dataQuality === "INSUFFICIENT") {
    risk = "INSUFFICIENT_DATA";
  } else if (params.currentInventory <= 0 && totalForecastDemand > 0) {
    risk = "OUT_OF_STOCK";
  } else if (daysOfInventoryRemaining === null) {
    risk = "NO_RECENT_DEMAND";
  } else if (daysOfInventoryRemaining <= config.risk.highDays) {
    risk = "HIGH";
  } else if (daysOfInventoryRemaining <= config.risk.mediumDays) {
    risk = "MEDIUM";
  } else if (daysOfInventoryRemaining <= config.risk.lowDays) {
    risk = "LOW";
  } else {
    risk = "HEALTHY";
  }

  // Trend classification
  const trend = calculateTrend(method, level, modelTrend, config);

  return {
    daysOfInventoryRemaining,
    predictedStockoutDate,
    risk,
    trend,
    forecast,
  };
}
