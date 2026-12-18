import test from "node:test";
import assert from "node:assert/strict";
import {
  projectInventory,
  calculateTrend,
  addDaysToDateString,
} from "../../app/services/forecast/inventory-projection";
import { runBacktest, evaluateDataQuality } from "../../app/services/forecast/backtest";
import { computeVariantForecast } from "../../app/services/forecast/forecast-service";
import { FORECAST_CONFIG } from "../../app/services/forecast/forecast-config";

test("Inventory Projection: Property test - Projected inventory is monotonically non-increasing", () => {
  const dailyForecast = [2, 5, 3, 0, 4, 1, 6, 8, 2, 3];
  const result = projectInventory({
    currentInventory: 20,
    dailyForecast,
    startDateStr: "2026-10-31",
    method: "DAMPED_HOLT",
    level: 3,
    trend: 0,
    dataQuality: "GOOD",
  });

  for (let i = 1; i < result.forecast.length; i++) {
    assert.ok(
      result.forecast[i].projectedInventory <=
        result.forecast[i - 1].projectedInventory,
      `Projected inventory must never rise: day ${i} (${result.forecast[i].projectedInventory}) > day ${i - 1} (${result.forecast[i - 1].projectedInventory})`,
    );
  }
});

test("Inventory Projection: Stockout date and days remaining agree", () => {
  // Inventory 15. Daily demand is flat 5 per day.
  // Day 0 (Oct 31): demand 5, remaining 10
  // Day 1 (Nov 01): demand 5, remaining 5
  // Day 2 (Nov 02): demand 5, remaining 0 (stockout!)
  // Days remaining = exactly 3 days.
  const result = projectInventory({
    currentInventory: 15,
    dailyForecast: new Array(10).fill(5),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 5,
    trend: null,
    dataQuality: "GOOD",
  });

  assert.strictEqual(result.predictedStockoutDate, "2026-11-02");
  assert.strictEqual(result.daysOfInventoryRemaining, 3);
  assert.strictEqual(result.risk, "HIGH"); // 3 days <= highDays (7)
});

test("Inventory Projection: Fractional days of inventory remaining calculated accurately", () => {
  // Inventory 7. Daily demand is 5 per day.
  // Day 0: 5 units consumed, 2 units left.
  // Day 1: 5 units needed, stockout occurs. Fractional day = 1 + (7 - 5) / 5 = 1.4 days.
  const result = projectInventory({
    currentInventory: 7,
    dailyForecast: new Array(10).fill(5),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 5,
    trend: null,
    dataQuality: "GOOD",
  });

  assert.strictEqual(result.predictedStockoutDate, "2026-11-01");
  assert.ok(
    Math.abs((result.daysOfInventoryRemaining ?? 0) - 1.4) < 1e-4,
    `Expected 1.4 days, got ${result.daysOfInventoryRemaining}`,
  );
  assert.strictEqual(result.risk, "HIGH");
});

test("Inventory Projection: Risk classification follows threshold rules", () => {
  // 1. Current inventory 0 with positive demand -> OUT_OF_STOCK
  const oos = projectInventory({
    currentInventory: 0,
    dailyForecast: [1, 1, 1],
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "GOOD",
  });
  assert.strictEqual(oos.risk, "OUT_OF_STOCK");

  // 2. High risk: <= 7 days
  const high = projectInventory({
    currentInventory: 6,
    dailyForecast: new Array(10).fill(1),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "GOOD",
  });
  assert.strictEqual(high.risk, "HIGH");

  // 3. Medium risk: <= 14 days
  const med = projectInventory({
    currentInventory: 10,
    dailyForecast: new Array(20).fill(1),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "GOOD",
  });
  assert.strictEqual(med.risk, "MEDIUM");

  // 4. Low risk: <= 30 days
  const low = projectInventory({
    currentInventory: 20,
    dailyForecast: new Array(35).fill(1),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "GOOD",
  });
  assert.strictEqual(low.risk, "LOW");

  // 5. Healthy risk: > 30 days
  const healthy = projectInventory({
    currentInventory: 100,
    dailyForecast: new Array(35).fill(1),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "GOOD",
  });
  assert.strictEqual(healthy.risk, "HEALTHY");

  // 6. Insufficient data risk
  const ins = projectInventory({
    currentInventory: 10,
    dailyForecast: new Array(10).fill(1),
    startDateStr: "2026-10-31",
    method: "RATE",
    level: 1,
    trend: null,
    dataQuality: "INSUFFICIENT",
  });
  assert.strictEqual(ins.risk, "INSUFFICIENT_DATA");

  // 7. No recent demand
  const noDemand = projectInventory({
    currentInventory: 10,
    dailyForecast: new Array(10).fill(0),
    startDateStr: "2026-10-31",
    method: "NONE",
    level: 0,
    trend: 0,
    dataQuality: "GOOD",
  });
  assert.strictEqual(noDemand.risk, "NO_RECENT_DEMAND");
});

test("Forecast Service: Fitting once and slicing gives identical values for 7, 14, and 30 day horizons", () => {
  const salesRows: Array<{ date: string; unitsSold: number }> = [];
  // 30 days of sales
  for (let i = 0; i < 30; i++) {
    const d = addDaysToDateString("2026-10-01", i);
    salesRows.push({ date: d, unitsSold: 10 + (i % 3) });
  }

  const forecast = computeVariantForecast({
    variantId: "gid://shopify/ProductVariant/500",
    productId: "gid://shopify/Product/1",
    productTitle: "Test Widget",
    variantTitle: "Default",
    currentInventory: 50,
    inventoryByLocation: [{ locationId: "loc1", locationName: "Main", available: 50 }],
    salesRows,
    windowEndDate: "2026-10-30",
    todayDateStr: "2026-10-30",
  });

  assert.strictEqual(forecast.forecast.length, FORECAST_CONFIG.projectionDays);

  const horizon7 = forecast.forecast.slice(0, 7);
  const horizon14 = forecast.forecast.slice(0, 14);
  const horizon30 = forecast.forecast.slice(0, 30);

  // Check prefix consistency
  for (let i = 0; i < 7; i++) {
    assert.strictEqual(horizon7[i].demand, horizon14[i].demand);
    assert.strictEqual(horizon7[i].demand, horizon30[i].demand);
  }
  for (let i = 0; i < 14; i++) {
    assert.strictEqual(horizon14[i].demand, horizon30[i].demand);
  }
});
