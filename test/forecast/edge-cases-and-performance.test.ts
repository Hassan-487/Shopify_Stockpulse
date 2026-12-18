import test from "node:test";
import assert from "node:assert/strict";
import { runBacktest, evaluateDataQuality } from "../../app/services/forecast/backtest";
import { forecastDemand, capSpikes } from "../../app/services/forecast/forecast-engine";
import { projectInventory, calculateTrend } from "../../app/services/forecast/inventory-projection";
import { computeVariantForecast } from "../../app/services/forecast/forecast-service";
import { FORECAST_CONFIG } from "../../app/services/forecast/forecast-config";

test("Edge Cases: Backtest skipped when history is too short or non-zero days are low", () => {
  // Only 15 observed days (< 21 minObservedDays)
  const shortSeries = new Array(15).fill(5);
  const outcomeShort = runBacktest(shortSeries);
  assert.strictEqual(outcomeShort.reliability, "UNTESTED");
  assert.strictEqual(outcomeShort.backtest, null);

  // 25 observed days, but only 4 non-zero days (< 8 minNonZeroDays)
  const sparseSeries = [...new Array(21).fill(0), 5, 6, 4, 3];
  const outcomeSparse = runBacktest(sparseSeries);
  assert.strictEqual(outcomeSparse.reliability, "UNTESTED");
  assert.strictEqual(outcomeSparse.backtest, null);
});

test("Edge Cases: Backtest fallback to BASELINE when candidate model has worse MAE", () => {
  // A volatile series where baseline moving average beats Holt
  // 28 days of alternating extreme oscillations
  const volatileSeries: number[] = [];
  for (let i = 0; i < 28; i++) {
    volatileSeries.push(i % 2 === 0 ? 30 : 0);
  }

  const outcome = runBacktest(volatileSeries);
  // Backtest executes
  if (outcome.backtest) {
    if (outcome.backtest.mae >= outcome.backtest.baselineMae) {
      assert.strictEqual(outcome.shouldFallbackToBaseline, true);
    }
  }
});

test("Edge Cases: Backtest bias sign correctly reflects over-forecasting and under-forecasting", () => {
  // Test bias calculation: bias = mean(forecast - actual)
  // If actuals in holdout are higher than history, model under-forecasts -> negative bias
  const risingStep = [...new Array(21).fill(5), ...new Array(7).fill(50)];
  const outcome = runBacktest(risingStep);
  if (outcome.backtest) {
    // Model trained on 5s forecasting 50s will under-forecast, so (forecast - actual) < 0
    assert.ok(outcome.backtest.bias < 0, `Expected negative bias for under-forecasting, got ${outcome.backtest.bias}`);
  }
});

test("Edge Cases: Trend classification correctly identifies INCREASING, DECREASING, and STABLE", () => {
  // Weekly change = (7 * T) / denom. Threshold is 0.15.
  // Increasing: weeklyChange > 0.15
  const inc = calculateTrend("DAMPED_HOLT", 10, 0.5); // (7 * 0.5) / 10 = 0.35 > 0.15
  assert.strictEqual(inc, "INCREASING");

  // Decreasing: weeklyChange < -0.15
  const dec = calculateTrend("DAMPED_HOLT", 10, -0.5); // (7 * -0.5) / 10 = -0.35 < -0.15
  assert.strictEqual(dec, "DECREASING");

  // Stable: -0.15 <= weeklyChange <= 0.15
  const stable = calculateTrend("DAMPED_HOLT", 10, 0.05); // (7 * 0.05) / 10 = 0.035
  assert.strictEqual(stable, "STABLE");

  // Unknown for other methods
  assert.strictEqual(calculateTrend("RATE", 10, 0.5), "UNKNOWN");
  assert.strictEqual(calculateTrend("CROSTON_SBA", 10, 0.5), "UNKNOWN");
  assert.strictEqual(calculateTrend("BASELINE", 10, 0.5), "UNKNOWN");
});

test("Edge Cases: Data sanitization handles NaN, Infinity, negative values, and nulls", () => {
  const dirtySeries = [null, NaN, Infinity, -10, 5, 0, null, 15, -3, 8];
  const res = forecastDemand(dirtySeries as any, { projectionDays: 7 });

  assert.ok(["RATE", "DAMPED_HOLT", "CROSTON_SBA"].includes(res.method));
  for (const d of res.daily) {
    assert.ok(Number.isFinite(d), `Forecast must be finite, got ${d}`);
    assert.ok(d >= 0, `Forecast must be non-negative, got ${d}`);
  }
});

test("Performance Benchmark: Forecasting throughput for 10, 100, and 1,000 variants", () => {
  const generateVariantSales = (seed: number): Array<{ date: string; unitsSold: number }> => {
    const rows: Array<{ date: string; unitsSold: number }> = [];
    const baseDemand = (seed % 15) + 1;
    for (let day = 1; day <= 30; day++) {
      const dayStr = `2026-10-${String(day).padStart(2, "0")}`;
      // Intermittent or regular sales pattern
      const units = seed % 3 === 0 ? (day % 4 === 0 ? baseDemand * 3 : 0) : baseDemand + (day % 3);
      rows.push({ date: dayStr, unitsSold: units });
    }
    return rows;
  };

  const runBenchmark = (count: number) => {
    const start = performance.now();
    for (let i = 0; i < count; i++) {
      const salesRows = generateVariantSales(i);
      computeVariantForecast({
        variantId: `gid://shopify/ProductVariant/${i}`,
        productId: `gid://shopify/Product/${Math.floor(i / 3)}`,
        productTitle: `Product ${Math.floor(i / 3)}`,
        variantTitle: `Variant ${i % 3}`,
        sku: `SKU-${i}`,
        currentInventory: 50,
        inventoryByLocation: [{ locationId: "loc1", locationName: "Main", available: 50 }],
        salesRows,
        windowEndDate: "2026-10-30",
        todayDateStr: "2026-10-30",
      });
    }
    const duration = performance.now() - start;
    const timePerVariant = duration / count;
    return { count, durationMs: duration, timePerVariantMs: timePerVariant };
  };

  const bench10 = runBenchmark(10);
  const bench100 = runBenchmark(100);
  const bench1000 = runBenchmark(1000);

  console.log(
    `[BENCHMARK] 10 variants: ${bench10.durationMs.toFixed(2)}ms (${bench10.timePerVariantMs.toFixed(3)}ms/var)`,
  );
  console.log(
    `[BENCHMARK] 100 variants: ${bench100.durationMs.toFixed(2)}ms (${bench100.timePerVariantMs.toFixed(3)}ms/var)`,
  );
  console.log(
    `[BENCHMARK] 1000 variants: ${bench1000.durationMs.toFixed(2)}ms (${bench1000.timePerVariantMs.toFixed(3)}ms/var)`,
  );

  // Assert target: 1,000 variants completes well under 2,000ms
  assert.ok(
    bench1000.durationMs < 2000,
    `1,000 variants took ${bench1000.durationMs}ms, exceeding 2000ms target`,
  );
});

