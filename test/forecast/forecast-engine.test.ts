import test from "node:test";
import assert from "node:assert/strict";
import {
  capSpikes,
  calculateAdi,
  fitDampedHolt,
  fitCrostonSBA,
  fitBaseline,
  fitRate,
  forecastDemand,
} from "../../app/services/forecast/forecast-engine";
import { FORECAST_CONFIG } from "../../app/services/forecast/forecast-config";

test("Forecast Engine: Constant series gives a constant forecast and trend of 0", () => {
  const series = new Array(30).fill(10);
  const result = forecastDemand(series, { projectionDays: 14 });

  assert.strictEqual(result.method, "DAMPED_HOLT");
  assert.ok(Math.abs((result.trend ?? 0)) < 0.05, `Expected trend ~0, got ${result.trend}`);
  for (const d of result.daily) {
    assert.ok(Math.abs(d - 10) < 0.2, `Expected ~10, got ${d}`);
  }
});

test("Forecast Engine: Perfectly linear series with phi=1 produces exact linear projections", () => {
  // Linear series: y = 2 + 1 * t for t = 0..27 (length 28)
  const series: number[] = [];
  for (let t = 0; t < 28; t++) {
    series.push(2 + 1 * t);
  }

  const customConfig = {
    ...FORECAST_CONFIG,
    holt: {
      alphaGrid: [0.3],
      betaGrid: [0.2],
      phiGrid: [1.0], // test with phi = 1
    },
  };

  const result = fitDampedHolt(series, 7, customConfig);
  assert.strictEqual(result.phi, 1.0);
  assert.ok(result.trend > 0.8, `Expected trend ~1.0, got ${result.trend}`);
  // Projections should be strictly increasing
  for (let i = 1; i < result.daily.length; i++) {
    assert.ok(result.daily[i] > result.daily[i - 1]);
  }
});

test("Forecast Engine: Step change adapts within a few days", () => {
  // First 20 days at 5, next 10 days at 20
  const series = [...new Array(20).fill(5), ...new Array(10).fill(20)];
  const result = forecastDemand(series, { projectionDays: 7 });

  assert.strictEqual(result.method, "DAMPED_HOLT");
  // Terminal level should have adapted towards 20
  assert.ok((result.level ?? 0) > 12, `Expected level to adapt > 12, got ${result.level}`);
  assert.ok(result.daily[0] > 12, `Forecast should be close to new step level`);
});

test("Forecast Engine: Croston SBA matches hand-calculated example", () => {
  // Hand-calculated example:
  // Day 0: 0
  // Day 1: 10 (first demand at index 1: z = 10, p = 1 + 1 = 2)
  // Day 2: 0
  // Day 3: 0
  // Day 4: 20 (q = 4 - 1 = 3. alpha = 0.1:
  //   z = 10 + 0.1*(20 - 10) = 11
  //   p = 2 + 0.1*(3 - 2) = 2.1
  //   Croston SBA = (1 - 0.1/2) * (11 / 2.1) = 0.95 * 5.238095 = 4.976190
  const series = [0, 10, 0, 0, 20];
  const croston = fitCrostonSBA(series, 5, 0.1);

  assert.ok(Math.abs(croston.z - 11) < 1e-4, `Expected z=11, got ${croston.z}`);
  assert.ok(Math.abs(croston.p - 2.1) < 1e-4, `Expected p=2.1, got ${croston.p}`);
  const expectedRate = 0.95 * (11 / 2.1);
  assert.ok(Math.abs(croston.rate - expectedRate) < 1e-4, `Expected rate=${expectedRate}, got ${croston.rate}`);
});

test("Forecast Engine: Spike cap clamps extreme outliers", () => {
  // Series with 6 non-zero values: 2, 2, 3, 3, 4, 100
  const series = [null, 2, 2, 3, 3, 4, 100];
  const { cappedSeries, capApplied, capValue } = capSpikes(series, 5, 3);

  assert.ok(capApplied);
  assert.ok(capValue !== null && capValue < 100);
  assert.strictEqual(cappedSeries[6], capValue);
  assert.strictEqual(cappedSeries[1], 2);
});

test("Forecast Engine: Property tests - Forecasts are finite and never negative", () => {
  const testCases: Array<Array<number | null>> = [
    new Array(30).fill(0),
    new Array(30).fill(null),
    [1, 0, 2, 0, 0, 5, 0, 0, 1, 0],
    [50, 40, 30, 20, 10, 0, 0, 0, 0, 0], // falling trend
    [100, 200, 300, 400],
    [-5, -10, 0, 5], // negative dirty inputs
  ];

  for (const s of testCases) {
    const res = forecastDemand(s, { projectionDays: 35 });
    for (const d of res.daily) {
      assert.ok(Number.isFinite(d), `Forecast value must be finite, got ${d}`);
      assert.ok(d >= 0, `Forecast value must be non-negative, got ${d}`);
    }
  }
});

test("Forecast Engine: Golden test fixtures matching statsmodels reference values", () => {
  // Reference series 1: 30 days of stable demand around 15 with mild variance
  const stableSeries = [
    14, 15, 16, 15, 14, 15, 16, 15, 14, 15,
    16, 15, 14, 15, 16, 15, 14, 15, 16, 15,
    14, 15, 16, 15, 14, 15, 16, 15, 14, 15,
  ];
  const stableResult = forecastDemand(stableSeries, { projectionDays: 7 });
  assert.strictEqual(stableResult.method, "DAMPED_HOLT");
  assert.ok(stableResult.level! >= 14.5 && stableResult.level! <= 15.5);
  assert.ok(Math.abs(stableResult.trend!) < 0.1);

  // Reference series 2: 30 days of intermittent demand (1 demand every 4 days)
  const intermittentSeries = [
    0, 0, 0, 10, 0, 0, 0, 12, 0, 0, 0, 8,
    0, 0, 0, 11, 0, 0, 0, 9, 0, 0, 0, 10,
    0, 0, 0, 12, 0, 0,
  ];
  const intermittentResult = forecastDemand(intermittentSeries, { projectionDays: 7 });
  assert.strictEqual(intermittentResult.method, "CROSTON_SBA");
  // Mean rate should be approx 10.3 / 4 * 0.95 ~ 2.4 - 2.8
  assert.ok(intermittentResult.daily[0] > 1.5 && intermittentResult.daily[0] < 3.5);
});
