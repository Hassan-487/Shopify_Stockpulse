import type { ForecastMethod } from "./forecast-engine";
import type { DataQualityLevel, ReliabilityLevel, BacktestResult } from "./backtest";
import type { ForecastRisk, ForecastTrend, ProjectedDay } from "./inventory-projection";

export type {
  ForecastMethod,
  DataQualityLevel,
  ReliabilityLevel,
  BacktestResult,
  ForecastRisk,
  ForecastTrend,
  ProjectedDay,
};

export interface LocationInventoryLevel {
  locationId: string;
  locationName: string;
  available: number;
}

export interface InventoryForecast {
  variantId: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  sku?: string | null;

  currentInventory: number;
  inventoryByLocation: LocationInventoryLevel[];

  window: {
    historicalDays: number;
    observedDays: number;
    nonZeroDays: number;
    totalUnitsSold: number;
    stockoutAdjusted: boolean;
  };

  method: ForecastMethod;
  averageDailyDemand: number; // observed rate (total units / observed days), for reference only
  expectedDailyDemand: number; // model output, mean of the first 7 forecast days

  forecast: Array<{ date: string; demand: number; projectedInventory: number }>; // length projectionDays

  trend: ForecastTrend;
  daysOfInventoryRemaining: number | null;
  predictedStockoutDate: string | null;

  risk: ForecastRisk;
  dataQuality: DataQualityLevel;
  reliability: ReliabilityLevel;

  backtest?: {
    mae: number;
    bias: number;
    wape: number | null;
    baselineMae: number;
    folds: number;
  };
  warnings: string[];
}

export interface ForecastSummaryMetrics {
  totalVariants: number;
  variantsAtRisk: number; // OUT_OF_STOCK + HIGH
  stockoutsWithin14Days: number;
  increasingDemandCount: number;
  insufficientDataCount: number;
}
