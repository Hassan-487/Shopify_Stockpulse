import { FORECAST_CONFIG, type ForecastConfig } from "./forecast-config";

export type ForecastMethod =
  | "DAMPED_HOLT"
  | "CROSTON_SBA"
  | "RATE"
  | "BASELINE"
  | "NONE";

export interface ForecastEngineResult {
  method: ForecastMethod;
  parameters: Record<string, number>;
  level: number | null;
  trend: number | null;
  daily: number[]; // length projectionDays, all finite and >= 0
  diagnostics: string[];
}

export interface HoltConfig {
  alphaGrid: readonly number[] | number[];
  betaGrid: readonly number[] | number[];
  phiGrid: readonly number[] | number[];
}

export interface ForecastEngineConfig {
  historicalDays: number;
  displayHorizons: readonly number[] | number[];
  projectionDays: number;
  minNonZeroDaysForModel: number;
  intermittentAdiThreshold: number;
  holt: HoltConfig;
  croston: { alpha: number };
  spikeCap: { minNonZeroDays: number; iqrMultiplier: number };
  trend: { weeklyChangeThreshold: number; minLevelUnitsPerDay: number };
  risk: { highDays: number; mediumDays: number; lowDays: number };
  dataQuality: {
    insufficientObservedDays: number;
    limitedObservedDays: number;
    goodObservedDays: number;
    insufficientNonZero: number;
    limitedNonZero: number;
    goodNonZero: number;
  };
  reliability: { highWape: number; mediumWape: number };
  backtest: { holdoutDays: number; minObservedDays: number; minNonZeroDays: number; folds: number };
  sync: { minIntervalMinutes: number; snapshotRetentionDays: number };
}

export interface ForecastEngineOptions {
  projectionDays?: number;
  config?: ForecastEngineConfig | ForecastConfig;
  forcedMethod?: ForecastMethod;
}

/**
 * Calculates percentile from a sorted array of numbers using linear interpolation.
 */
export function calculatePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Spike control:
 * If a variant has at least spikeCap.minNonZeroDays non-zero days,
 * cap each daily value at Q3 + 3 * IQR of the non-zero values.
 */
export function capSpikes(
  series: Array<number | null>,
  minNonZeroDays: number = FORECAST_CONFIG.spikeCap.minNonZeroDays,
  iqrMultiplier: number = FORECAST_CONFIG.spikeCap.iqrMultiplier,
): { cappedSeries: Array<number | null>; capApplied: boolean; capValue: number | null } {
  const nonZeroValues = series.filter(
    (v): v is number => v !== null && Number.isFinite(v) && v > 0,
  );

  if (nonZeroValues.length < minNonZeroDays) {
    return { cappedSeries: [...series], capApplied: false, capValue: null };
  }

  const sorted = [...nonZeroValues].sort((a, b) => a - b);
  const q1 = calculatePercentile(sorted, 25);
  const q3 = calculatePercentile(sorted, 75);
  const iqr = q3 - q1;
  const cap = q3 + iqrMultiplier * iqr;

  let capApplied = false;
  const cappedSeries = series.map((val) => {
    if (val === null || !Number.isFinite(val)) return val;
    if (val > cap) {
      capApplied = true;
      return cap;
    }
    return val;
  });

  return { cappedSeries, capApplied, capValue: cap };
}

/**
 * Calculates average inter-demand interval (ADI).
 * ADI = observedDays / nonZeroDays
 */
export function calculateAdi(observedDays: number, nonZeroDays: number): number {
  if (nonZeroDays === 0) return Infinity;
  return observedDays / nonZeroDays;
}

/**
 * Damped Holt exponential smoothing model.
 * Fits level and trend, performing a grid search over alpha, beta, and phi.
 */
export function fitDampedHolt(
  series: Array<number | null>,
  projectionDays: number,
  config: { holt: HoltConfig } = FORECAST_CONFIG,
): {
  daily: number[];
  level: number;
  trend: number;
  alpha: number;
  beta: number;
  phi: number;
  sse: number;
} {
  const observedIndices: number[] = [];
  const observedValues: number[] = [];

  for (let i = 0; i < series.length; i++) {
    const val = series[i];
    if (val !== null && Number.isFinite(val)) {
      observedIndices.push(i);
      observedValues.push(val);
    }
  }

  const observedCount = observedValues.length;
  if (observedCount === 0) {
    return {
      daily: new Array(projectionDays).fill(0),
      level: 0,
      trend: 0,
      alpha: config.holt.alphaGrid[0],
      beta: config.holt.betaGrid[0],
      phi: config.holt.phiGrid[0],
      sse: 0,
    };
  }

  // Initialization:
  // L0 = mean of the first min(7, observedDays) observed days
  const initLCount = Math.min(7, observedCount);
  let sumL0 = 0;
  for (let i = 0; i < initLCount; i++) {
    sumL0 += observedValues[i];
  }
  const L0 = sumL0 / initLCount;

  // T0 = (mean of days 8 to 14 - mean of days 1 to 7) / 7 when at least 14 observed days exist, otherwise 0
  let T0 = 0;
  if (observedCount >= 14) {
    let sumTSecond = 0;
    for (let i = 7; i < 14; i++) {
      sumTSecond += observedValues[i];
    }
    const meanSecond = sumTSecond / 7;
    const meanFirst = sumL0 / 7;
    T0 = (meanSecond - meanFirst) / 7;
  }

  // Grid search over alpha, beta, phi
  let bestSSE = Infinity;
  let bestParams: { alpha: number; beta: number; phi: number } = {
    alpha: config.holt.alphaGrid[0],
    beta: config.holt.betaGrid[0],
    phi: config.holt.phiGrid[0],
  };

  for (const alpha of config.holt.alphaGrid) {
    for (const beta of config.holt.betaGrid) {
      for (const phi of config.holt.phiGrid) {
        let L = L0;
        let T = T0;
        let sse = 0;

        for (let t = 0; t < series.length; t++) {
          const y = series[t];
          if (y !== null && Number.isFinite(y)) {
            // One-step-ahead forecast before observing y_t
            const yHat = L + phi * T;
            const err = y - yHat;
            sse += err * err;

            // Update level and trend
            const prevL = L;
            L = alpha * y + (1 - alpha) * (prevL + phi * T);
            T = beta * (L - prevL) + (1 - beta) * phi * T;
          } else {
            // Missing observation: advance state without correcting
            L = L + phi * T;
            T = phi * T;
          }
        }

        // Tie-breaking: smaller alpha, then beta, then phi
        if (sse < bestSSE) {
          bestSSE = sse;
          bestParams = { alpha, beta, phi };
        }
      }
    }
  }

  // Fit final run with best parameters to get terminal level and trend
  let finalL = L0;
  let finalT = T0;
  for (let t = 0; t < series.length; t++) {
    const y = series[t];
    if (y !== null && Number.isFinite(y)) {
      const prevL = finalL;
      finalL = bestParams.alpha * y + (1 - bestParams.alpha) * (prevL + bestParams.phi * finalT);
      finalT = bestParams.beta * (finalL - prevL) + (1 - bestParams.beta) * bestParams.phi * finalT;
    } else {
      finalL = finalL + bestParams.phi * finalT;
      finalT = bestParams.phi * finalT;
    }
  }

  // Generate projections for h = 1..projectionDays
  // F_(t+h) = max(0, L_t + (phi + phi^2 + ... + phi^h) * T_t)
  const daily: number[] = [];
  let cumulativePhi = 0;
  let currentPhiPower = 1;

  for (let h = 1; h <= projectionDays; h++) {
    currentPhiPower *= bestParams.phi;
    cumulativePhi += currentPhiPower;
    const forecastVal = Math.max(0, finalL + cumulativePhi * finalT);
    daily.push(Number.isFinite(forecastVal) ? forecastVal : 0);
  }

  return {
    daily,
    level: finalL,
    trend: finalT,
    alpha: bestParams.alpha,
    beta: bestParams.beta,
    phi: bestParams.phi,
    sse: bestSSE,
  };
}

/**
 * Croston method with Syntetos-Boylan Adjustment (SBA).
 * Used for intermittent demand series.
 */
export function fitCrostonSBA(
  series: Array<number | null>,
  projectionDays: number,
  alpha: number = FORECAST_CONFIG.croston.alpha,
): { daily: number[]; rate: number; z: number; p: number } {
  let z: number | null = null; // estimated demand size
  let p: number | null = null; // estimated inter-demand interval
  let lastDemandIndex = -1;

  for (let t = 0; t < series.length; t++) {
    const y = series[t];
    if (y === null || !Number.isFinite(y)) continue;

    if (y > 0) {
      if (z === null || p === null) {
        // Initialization on the first demand occurrence:
        // z = first non-zero size, p = first interval (days elapsed to first demand)
        z = y;
        p = Math.max(1, t + 1);
      } else {
        const q = Math.max(1, t - lastDemandIndex);
        z = z + alpha * (y - z);
        p = p + alpha * (q - p);
      }
      lastDemandIndex = t;
    }
  }

  if (z === null || p === null || p <= 0) {
    return {
      daily: new Array(projectionDays).fill(0),
      rate: 0,
      z: 0,
      p: 1,
    };
  }

  // Syntetos-Boylan adjustment: (1 - alpha / 2) * (z / p)
  const adjustedRate = Math.max(0, (1 - alpha / 2) * (z / p));
  const rate = Number.isFinite(adjustedRate) ? adjustedRate : 0;
  const daily = new Array(projectionDays).fill(rate);

  return { daily, rate, z, p };
}

/**
 * Baseline method:
 * Mean of the last 14 observed days, projected as a flat forecast.
 */
export function fitBaseline(
  series: Array<number | null>,
  projectionDays: number,
): { daily: number[]; rate: number } {
  const observedValues: number[] = [];
  for (let i = series.length - 1; i >= 0; i--) {
    const val = series[i];
    if (val !== null && Number.isFinite(val)) {
      observedValues.push(val);
      if (observedValues.length >= 14) break;
    }
  }

  if (observedValues.length === 0) {
    return { daily: new Array(projectionDays).fill(0), rate: 0 };
  }

  const sum = observedValues.reduce((acc, v) => acc + v, 0);
  const rate = Math.max(0, sum / observedValues.length);
  const safeRate = Number.isFinite(rate) ? rate : 0;
  return { daily: new Array(projectionDays).fill(safeRate), rate: safeRate };
}

/**
 * Rate method:
 * Flat forecast equal to total units divided by observed days.
 */
export function fitRate(
  series: Array<number | null>,
  projectionDays: number,
): { daily: number[]; rate: number } {
  let totalUnits = 0;
  let observedDays = 0;

  for (const val of series) {
    if (val !== null && Number.isFinite(val)) {
      observedDays++;
      totalUnits += Math.max(0, val);
    }
  }

  if (observedDays === 0) {
    return { daily: new Array(projectionDays).fill(0), rate: 0 };
  }

  const rate = Math.max(0, totalUnits / observedDays);
  const safeRate = Number.isFinite(rate) ? rate : 0;
  return { daily: new Array(projectionDays).fill(safeRate), rate: safeRate };
}

/**
 * Pure Demand Forecast Engine
 * Accepts a series of numbers/nulls and returns the forecast result.
 * Completely free of Shopify, React, or Prisma imports.
 */
export function forecastDemand(
  series: Array<number | null>,
  options: ForecastEngineOptions = {},
): ForecastEngineResult {
  const config = options.config || FORECAST_CONFIG;
  const projectionDays = options.projectionDays || config.projectionDays;
  const diagnostics: string[] = [];

  // 1. Calculate basic series statistics
  let observedDays = 0;
  let nonZeroDays = 0;
  let totalUnits = 0;

  for (const val of series) {
    if (val !== null && Number.isFinite(val)) {
      observedDays++;
      if (val > 0) {
        nonZeroDays++;
        totalUnits += val;
      }
    }
  }

  diagnostics.push(
    `observedDays: ${observedDays}, nonZeroDays: ${nonZeroDays}, totalUnits: ${totalUnits}`,
  );

  // 2. Select initial method if not forced
  let method: ForecastMethod = options.forcedMethod || "NONE";

  if (!options.forcedMethod) {
    if (nonZeroDays === 0) {
      method = "NONE";
    } else if (nonZeroDays < config.minNonZeroDaysForModel) {
      method = "RATE";
    } else {
      const adi = calculateAdi(observedDays, nonZeroDays);
      diagnostics.push(`ADI: ${adi.toFixed(2)}`);
      if (adi > config.intermittentAdiThreshold) {
        method = "CROSTON_SBA";
      } else {
        method = "DAMPED_HOLT";
      }
    }
  }

  // 3. Apply spike control on series for fitting (raw values remain intact for diagnostics)
  const { cappedSeries, capApplied, capValue } = capSpikes(
    series,
    config.spikeCap.minNonZeroDays,
    config.spikeCap.iqrMultiplier,
  );
  if (capApplied && capValue !== null) {
    diagnostics.push(`Spike capping applied at ${capValue.toFixed(2)} units`);
  }

  // 4. Fit chosen method
  switch (method) {
    case "NONE": {
      return {
        method: "NONE",
        parameters: {},
        level: 0,
        trend: 0,
        daily: new Array(projectionDays).fill(0),
        diagnostics,
      };
    }

    case "RATE": {
      const rateResult = fitRate(series, projectionDays);
      return {
        method: "RATE",
        parameters: { rate: rateResult.rate },
        level: rateResult.rate,
        trend: null, // Trend is UNKNOWN for RATE
        daily: rateResult.daily,
        diagnostics,
      };
    }

    case "BASELINE": {
      const baseResult = fitBaseline(series, projectionDays);
      return {
        method: "BASELINE",
        parameters: { rate: baseResult.rate },
        level: baseResult.rate,
        trend: null,
        daily: baseResult.daily,
        diagnostics,
      };
    }

    case "CROSTON_SBA": {
      const crostonResult = fitCrostonSBA(
        cappedSeries,
        projectionDays,
        config.croston.alpha,
      );
      return {
        method: "CROSTON_SBA",
        parameters: {
          alpha: config.croston.alpha,
          z: crostonResult.z,
          p: crostonResult.p,
          rate: crostonResult.rate,
        },
        level: crostonResult.rate,
        trend: null, // Trend is UNKNOWN for CROSTON_SBA
        daily: crostonResult.daily,
        diagnostics,
      };
    }

    case "DAMPED_HOLT": {
      const holtResult = fitDampedHolt(cappedSeries, projectionDays, config);
      return {
        method: "DAMPED_HOLT",
        parameters: {
          alpha: holtResult.alpha,
          beta: holtResult.beta,
          phi: holtResult.phi,
          sse: holtResult.sse,
        },
        level: holtResult.level,
        trend: holtResult.trend,
        daily: holtResult.daily,
        diagnostics,
      };
    }
  }
}
