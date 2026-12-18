
export const FORECAST_CONFIG = {
  historicalDays: 30, // supported: 7, 14, 30, 60, 90 (above ~60 needs read_all_orders)
  displayHorizons: [7, 14, 30] as const,
  projectionDays: 35, // must stay at least 31 so HEALTHY (>30 days) can be decided
  minNonZeroDaysForModel: 5,
  intermittentAdiThreshold: 1.32,
  holt: {
    alphaGrid: [0.1, 0.2, 0.3, 0.5],
    betaGrid: [0.05, 0.1, 0.2],
    phiGrid: [0.9, 0.95, 0.98],
  },
  croston: { alpha: 0.1 },
  spikeCap: { minNonZeroDays: 5, iqrMultiplier: 3 },
  trend: { weeklyChangeThreshold: 0.15, minLevelUnitsPerDay: 0.5 },
  risk: { highDays: 7, mediumDays: 14, lowDays: 30 },
  dataQuality: {
    insufficientObservedDays: 7,
    limitedObservedDays: 14,
    goodObservedDays: 21,
    insufficientNonZero: 3,
    limitedNonZero: 5,
    goodNonZero: 8,
  },
  reliability: { highWape: 0.35, mediumWape: 0.6 },
  backtest: { holdoutDays: 7, minObservedDays: 21, minNonZeroDays: 8, folds: 2 },
  sync: { minIntervalMinutes: 30, snapshotRetentionDays: 120 },
} as const;

export type ForecastConfig = typeof FORECAST_CONFIG;
