import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";
import {
  forecastDemand,
  type ForecastMethod,
  type ForecastEngineResult,
} from "./forecast-engine";

export type DataQualityLevel = "INSUFFICIENT" | "LIMITED" | "MODERATE" | "GOOD";
export type ReliabilityLevel = "UNTESTED" | "LOW" | "MEDIUM" | "HIGH";

export interface BacktestResult {
  mae: number;
  bias: number;
  wape: number | null;
  baselineMae: number;
  folds: number;
  passed: boolean;
}

/**
 * Assesses data quality based on observedDays and nonZeroDays.
 * Data quality describes the history, not the model.
 */
export function evaluateDataQuality(
  observedDays: number,
  nonZeroDays: number,
  config = FORECAST_CONFIG,
): DataQualityLevel {
  const dq = config.dataQuality;
  if (observedDays < dq.insufficientObservedDays || nonZeroDays < dq.insufficientNonZero) {
    return "INSUFFICIENT";
  }
  if (observedDays < dq.limitedObservedDays || nonZeroDays < dq.limitedNonZero) {
    return "LIMITED";
  }
  if (observedDays < dq.goodObservedDays || nonZeroDays < dq.goodNonZero) {
    return "MODERATE";
  }
  return "GOOD";
}

/**
 * Executes a rolling-origin backtest for the series.
 * Evaluates candidate model against baseline holdouts.
 */
export function runBacktest(
  series: Array<number | null>,
  config = FORECAST_CONFIG,
): {
  backtest: BacktestResult | null;
  reliability: ReliabilityLevel;
  shouldFallbackToBaseline: boolean;
} {
  const { holdoutDays, minObservedDays, minNonZeroDays, folds } = config.backtest;

  // Count total observed and non-zero days
  let observedDays = 0;
  let nonZeroDays = 0;
  for (const v of series) {
    if (v !== null && Number.isFinite(v)) {
      observedDays++;
      if (v > 0) nonZeroDays++;
    }
  }

  // Check if series qualifies for backtest
  const requiredLength = holdoutDays * folds + 7;
  if (
    observedDays < minObservedDays ||
    nonZeroDays < minNonZeroDays ||
    series.length < requiredLength
  ) {
    return {
      backtest: null,
      reliability: "UNTESTED",
      shouldFallbackToBaseline: false,
    };
  }

  let totalModelAbsError = 0;
  let totalModelSignedError = 0;
  let totalBaselineAbsError = 0;
  let totalActualUnits = 0;
  let wapeModelAbsError = 0;
  let wapeActualUnits = 0;
  let totalEvaluatedDays = 0;
  let completedFolds = 0;

  for (let fold = 1; fold <= folds; fold++) {
    // Cutoff index: fold 1 tests [N - 14, N - 7), fold 2 tests [N - 7, N)
    const holdoutEnd = series.length - (folds - fold) * holdoutDays;
    const holdoutStart = holdoutEnd - holdoutDays;

    const trainSlice = series.slice(0, holdoutStart);
    const testSlice = series.slice(holdoutStart, holdoutEnd);

    // Ensure training slice has sufficient observations
    let trainObserved = 0;
    let trainNonZero = 0;
    for (const val of trainSlice) {
      if (val !== null && Number.isFinite(val)) {
        trainObserved++;
        if (val > 0) trainNonZero++;
      }
    }
    if (trainObserved < 7 || trainNonZero < 2) continue;

    // Train candidate model on trainSlice
    const modelResult = forecastDemand(trainSlice, {
      projectionDays: holdoutDays,
      config,
    });

    // Train baseline model on trainSlice
    const baselineResult = forecastDemand(trainSlice, {
      projectionDays: holdoutDays,
      config,
      forcedMethod: "BASELINE",
    });

    let foldActualSum = 0;
    let foldModelAbsError = 0;
    let foldEvaluated = 0;

    for (let day = 0; day < holdoutDays; day++) {
      const actual = testSlice[day];
      if (actual !== null && Number.isFinite(actual)) {
        const modelForecast = modelResult.daily[day] ?? 0;
        const baselineForecast = baselineResult.daily[day] ?? 0;

        const modelErr = modelForecast - actual;
        const baseErr = baselineForecast - actual;

        const absErr = Math.abs(modelErr);
        totalModelAbsError += absErr;
        foldModelAbsError += absErr;
        totalModelSignedError += modelErr;
        totalBaselineAbsError += Math.abs(baseErr);
        totalActualUnits += actual;
        foldActualSum += actual;
        totalEvaluatedDays++;
        foldEvaluated++;
      }
    }

    if (foldEvaluated > 0) {
      completedFolds++;
      // WAPE: skip folds where actuals sum to 0
      if (foldActualSum > 0) {
        wapeModelAbsError += foldModelAbsError;
        wapeActualUnits += foldActualSum;
      }
    }
  }

  if (completedFolds === 0 || totalEvaluatedDays === 0) {
    return {
      backtest: null,
      reliability: "UNTESTED",
      shouldFallbackToBaseline: false,
    };
  }

  const modelMae = totalModelAbsError / totalEvaluatedDays;
  const bias = totalModelSignedError / totalEvaluatedDays;
  const baselineMae = totalBaselineAbsError / totalEvaluatedDays;
  const wape = wapeActualUnits > 0 ? wapeModelAbsError / wapeActualUnits : null;

  // Model must strictly beat baseline MAE; otherwise fallback to baseline
  const passed = modelMae < baselineMae;
  const shouldFallbackToBaseline = !passed;

  let reliability: ReliabilityLevel = "LOW";
  if (wape !== null) {
    if (wape <= config.reliability.highWape) {
      reliability = "HIGH";
    } else if (wape <= config.reliability.mediumWape) {
      reliability = "MEDIUM";
    } else {
      reliability = "LOW";
    }
  }

  return {
    backtest: {
      mae: modelMae,
      bias,
      wape,
      baselineMae,
      folds: completedFolds,
      passed,
    },
    reliability,
    shouldFallbackToBaseline,
  };
}
