import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";
import { forecastDemand, type ForecastEngineResult } from "./forecast-engine";
import { evaluateDataQuality, runBacktest } from "./backtest";
import { projectInventory, addDaysToDateString } from "./inventory-projection";
import {
  buildVariantDailySeries,
  type BuildSeriesParams,
} from "./series-builder";
import type {
  InventoryForecast,
  LocationInventoryLevel,
  ForecastSummaryMetrics,
} from "./types";

export interface ComputeVariantForecastParams {
  variantId: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  sku?: string | null;
  variantCreatedAt?: string | null;
  currentInventory: number;
  inventoryByLocation: LocationInventoryLevel[];
  salesRows: Array<{ date: string; unitsSold: number }>;
  snapshotRows?: Array<{ date: string; totalAvailable: number }>;
  windowEndDate: string; // Yesterday in shop timezone (YYYY-MM-DD)
  todayDateStr: string; // Today in shop timezone (YYYY-MM-DD)
  config?: ForecastConfig;
}

/**
 * Computes a complete typed InventoryForecast for a single variant.
 * Fast, pure orchestration of series building, evaluation, fitting, and projection.
 */
export function computeVariantForecast(
  params: ComputeVariantForecastParams,
): InventoryForecast {
  const config = params.config || FORECAST_CONFIG;
  const tomorrowDateStr = addDaysToDateString(params.todayDateStr, 1);

  // 1. Build zero-filled, sanitized daily series
  const seriesData = buildVariantDailySeries(
    {
      variantId: params.variantId,
      variantCreatedAt: params.variantCreatedAt,
      historicalDays: config.historicalDays,
      windowEndDate: params.windowEndDate,
      salesRows: params.salesRows,
      snapshotRows: params.snapshotRows,
      currentInventory: params.currentInventory,
    },
    config,
  );

  const {
    series,
    observedDays,
    nonZeroDays,
    totalUnitsSold,
    stockoutAdjusted,
  } = seriesData;
  const warnings = [...seriesData.warnings];

  // 2. Evaluate historical data quality
  const dataQuality = evaluateDataQuality(observedDays, nonZeroDays, config);

  // 3. Early exit: Variants with no sales skip all modelling
  if (nonZeroDays === 0 || totalUnitsSold === 0) {
    const projection = projectInventory({
      currentInventory: params.currentInventory,
      dailyForecast: new Array(config.projectionDays).fill(0),
      startDateStr: tomorrowDateStr,
      method: "NONE",
      level: 0,
      trend: 0,
      dataQuality,
      config,
    });

    return {
      variantId: params.variantId,
      productId: params.productId,
      productTitle: params.productTitle,
      variantTitle: params.variantTitle,
      sku: params.sku ?? null,
      currentInventory: params.currentInventory,
      inventoryByLocation: params.inventoryByLocation,
      window: {
        historicalDays: config.historicalDays,
        observedDays,
        nonZeroDays,
        totalUnitsSold,
        stockoutAdjusted,
      },
      method: "NONE",
      averageDailyDemand: 0,
      expectedDailyDemand: 0,
      forecast: projection.forecast.map((f) => ({
        date: f.date,
        demand: f.demand,
        projectedInventory: f.projectedInventory,
      })),
      trend: "UNKNOWN",
      daysOfInventoryRemaining: projection.daysOfInventoryRemaining,
      predictedStockoutDate: projection.predictedStockoutDate,
      risk: projection.risk,
      dataQuality,
      reliability: "UNTESTED",
      warnings,
    };
  }

  // 4. Backtesting and model validation
  const backtestOutcome = runBacktest(series, config);
  const forcedMethod = backtestOutcome.shouldFallbackToBaseline
    ? "BASELINE"
    : undefined;

  // 5. Fit model
  const engineResult: ForecastEngineResult = forecastDemand(series, {
    projectionDays: config.projectionDays,
    config,
    forcedMethod,
  });

  // Calculate observed average daily demand
  const averageDailyDemand =
    observedDays > 0 ? Number((totalUnitsSold / observedDays).toFixed(2)) : 0;

  // Expected daily demand: mean of the first 7 forecast days
  const first7 = engineResult.daily.slice(0, 7);
  const first7Sum = first7.reduce((acc, v) => acc + v, 0);
  const expectedDailyDemand = Number(
    (first7Sum / Math.max(1, first7.length)).toFixed(2),
  );

  // 6. Project inventory forward
  const projection = projectInventory({
    currentInventory: params.currentInventory,
    dailyForecast: engineResult.daily,
    startDateStr: tomorrowDateStr,
    method: engineResult.method,
    level: engineResult.level,
    trend: engineResult.trend,
    dataQuality,
    config,
  });

  return {
    variantId: params.variantId,
    productId: params.productId,
    productTitle: params.productTitle,
    variantTitle: params.variantTitle,
    sku: params.sku ?? null,
    currentInventory: params.currentInventory,
    inventoryByLocation: params.inventoryByLocation,
    window: {
      historicalDays: config.historicalDays,
      observedDays,
      nonZeroDays,
      totalUnitsSold,
      stockoutAdjusted,
    },
    method: engineResult.method,
    averageDailyDemand,
    expectedDailyDemand,
    forecast: projection.forecast.map((f) => ({
      date: f.date,
      demand: Number(f.demand.toFixed(2)),
      projectedInventory: Math.round(f.projectedInventory),
    })),
    trend: projection.trend,
    daysOfInventoryRemaining:
      projection.daysOfInventoryRemaining !== null
        ? Number(projection.daysOfInventoryRemaining.toFixed(1))
        : null,
    predictedStockoutDate: projection.predictedStockoutDate,
    risk: projection.risk,
    dataQuality,
    reliability: backtestOutcome.reliability,
    backtest: backtestOutcome.backtest
      ? {
          mae: Number(backtestOutcome.backtest.mae.toFixed(2)),
          bias: Number(backtestOutcome.backtest.bias.toFixed(2)),
          wape:
            backtestOutcome.backtest.wape !== null
              ? Number(backtestOutcome.backtest.wape.toFixed(2))
              : null,
          baselineMae: Number(backtestOutcome.backtest.baselineMae.toFixed(2)),
          folds: backtestOutcome.backtest.folds,
        }
      : undefined,
    warnings,
  };
}

/**
 * Computes summary metrics across a collection of variant forecasts.
 */
export function computeSummaryMetrics(
  forecasts: InventoryForecast[],
): ForecastSummaryMetrics {
  let variantsAtRisk = 0;
  let stockoutsWithin14Days = 0;
  let increasingDemandCount = 0;
  let insufficientDataCount = 0;

  for (const f of forecasts) {
    if (f.risk === "OUT_OF_STOCK" || f.risk === "HIGH") {
      variantsAtRisk++;
    }

    if (
      f.daysOfInventoryRemaining !== null &&
      f.daysOfInventoryRemaining <= 14 &&
      f.currentInventory > 0
    ) {
      stockoutsWithin14Days++;
    }

    if (f.trend === "INCREASING") {
      increasingDemandCount++;
    }

    if (f.dataQuality === "INSUFFICIENT" || f.risk === "INSUFFICIENT_DATA") {
      insufficientDataCount++;
    }
  }

  return {
    totalVariants: forecasts.length,
    variantsAtRisk,
    stockoutsWithin14Days,
    increasingDemandCount,
    insufficientDataCount,
  };
}
