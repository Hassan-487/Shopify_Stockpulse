import test from "node:test";
import assert from "node:assert/strict";
import { buildVariantDailySeries } from "../../app/services/forecast/series-builder";

test("Series Builder: Fills missing sales days with 0 and preserves all historical days", () => {
  const result = buildVariantDailySeries({
    variantId: "gid://shopify/ProductVariant/1",
    historicalDays: 14,
    windowEndDate: "2026-10-29",
    salesRows: [
      { date: "2026-10-29", unitsSold: 5 },
      { date: "2026-10-27", unitsSold: 3 },
    ],
    currentInventory: 20,
  });

  assert.strictEqual(result.dates.length, 14);
  assert.strictEqual(result.series.length, 14);
  assert.strictEqual(result.dates[13], "2026-10-29");
  assert.strictEqual(result.dates[0], "2026-10-16");

  // Day 13 is Oct 29 (5 units)
  assert.strictEqual(result.series[13], 5);
  // Day 12 is Oct 28 (0 units - filled zero)
  assert.strictEqual(result.series[12], 0);
  // Day 11 is Oct 27 (3 units)
  assert.strictEqual(result.series[11], 3);

  assert.strictEqual(result.observedDays, 14);
  assert.strictEqual(result.nonZeroDays, 2);
  assert.strictEqual(result.totalUnitsSold, 8);
});

test("Series Builder: Days before variant existed are marked null (missing) and not observed", () => {
  const result = buildVariantDailySeries({
    variantId: "gid://shopify/ProductVariant/2",
    variantCreatedAt: "2026-10-25T10:00:00Z", // Created 5 days ago (Oct 25 to Oct 29)
    historicalDays: 10,
    windowEndDate: "2026-10-29", // Oct 20 to Oct 29
    salesRows: [{ date: "2026-10-26", unitsSold: 4 }],
    currentInventory: 15,
  });

  assert.strictEqual(result.series.length, 10);
  // Oct 20, 21, 22, 23, 24 are before Oct 25 -> must be null
  for (let i = 0; i < 5; i++) {
    assert.strictEqual(result.series[i], null, `Day ${result.dates[i]} should be null`);
  }
  // Oct 25 to Oct 29 are observed (5 days)
  assert.strictEqual(result.observedDays, 5);
  assert.strictEqual(result.nonZeroDays, 1);
  assert.strictEqual(result.totalUnitsSold, 4);
});

test("Series Builder: Out of stock days marked null and stockoutAdjusted reflects snapshot availability", () => {
  const resultWithStockout = buildVariantDailySeries({
    variantId: "gid://shopify/ProductVariant/3",
    historicalDays: 5,
    windowEndDate: "2026-10-29", // Oct 25 to Oct 29
    salesRows: [],
    snapshotRows: [
      { date: "2026-10-25", totalAvailable: 10 },
      { date: "2026-10-26", totalAvailable: 0 }, // Out of stock
      { date: "2026-10-27", totalAvailable: 0 }, // Out of stock
      { date: "2026-10-28", totalAvailable: 5 },
      { date: "2026-10-29", totalAvailable: 5 },
    ],
    currentInventory: 5,
  });

  assert.strictEqual(resultWithStockout.series[1], null); // Oct 26 stockout
  assert.strictEqual(resultWithStockout.series[2], null); // Oct 27 stockout
  assert.strictEqual(resultWithStockout.series[0], 0); // Oct 25 observed zero
  assert.strictEqual(resultWithStockout.series[3], 0); // Oct 28 observed zero
  assert.strictEqual(resultWithStockout.observedDays, 3);
  assert.strictEqual(resultWithStockout.stockoutAdjusted, true);

  // When snapshots are missing for some dates, stockoutAdjusted is false
  const resultMissingSnapshots = buildVariantDailySeries({
    variantId: "gid://shopify/ProductVariant/3",
    historicalDays: 5,
    windowEndDate: "2026-10-29",
    salesRows: [],
    snapshotRows: [{ date: "2026-10-29", totalAvailable: 5 }],
    currentInventory: 5,
  });
  assert.strictEqual(resultMissingSnapshots.stockoutAdjusted, false);
  assert.ok(
    resultMissingSnapshots.warnings.includes("HISTORICAL_STOCKOUT_DATA_INCOMPLETE"),
  );
});

test("Series Builder: Adds OUT_OF_STOCK_DEMAND_MAY_BE_UNDERSTATED warning when current inventory <= 0", () => {
  const result = buildVariantDailySeries({
    variantId: "gid://shopify/ProductVariant/4",
    historicalDays: 7,
    windowEndDate: "2026-10-29",
    salesRows: [{ date: "2026-10-28", unitsSold: 10 }],
    currentInventory: 0, // Currently out of stock
  });

  assert.ok(
    result.warnings.includes("OUT_OF_STOCK_DEMAND_MAY_BE_UNDERSTATED"),
  );
});
