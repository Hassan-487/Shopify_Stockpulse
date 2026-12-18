import test from "node:test";
import assert from "node:assert/strict";
import {
  formatInTimeZone,
  computeSyncWindow,
  normalizeOrderAndAggregate,
  type RawOrderNode,
  type SyncDiagnostics,
} from "../../app/services/forecast/sales-sync.server";

test("Sales Sync: Timezone conversion correctly formats local midnight boundary", () => {
  // 2026-10-15T03:30:00Z in America/New_York (UTC-4) is 2026-10-14 23:30
  const dateBeforeMidnight = new Date("2026-10-15T03:30:00Z");
  assert.strictEqual(
    formatInTimeZone(dateBeforeMidnight, "America/New_York"),
    "2026-10-14",
  );

  // 2026-10-15T04:30:00Z in America/New_York (UTC-4) is 2026-10-15 00:30
  const dateAfterMidnight = new Date("2026-10-15T04:30:00Z");
  assert.strictEqual(
    formatInTimeZone(dateAfterMidnight, "America/New_York"),
    "2026-10-15",
  );
});

test("Sales Sync: ComputeSyncWindow strictly excludes today and spans exactly historicalDays ending yesterday", () => {
  // Reference date: 2026-10-30 12:00:00 in America/New_York
  const refDate = new Date("2026-10-30T16:00:00Z");
  const { todayStr, yesterdayStr, windowStart, windowEnd } = computeSyncWindow(
    "America/New_York",
    30,
    refDate,
  );

  assert.strictEqual(todayStr, "2026-10-30");
  assert.strictEqual(yesterdayStr, "2026-10-29");
  assert.strictEqual(windowEnd, "2026-10-29");
  assert.strictEqual(windowStart, "2026-09-30"); // 30 complete days: Sept 30 to Oct 29 (Sept has 30 days)

  // Verify exactly 30 dates in window
  let count = 0;
  let curr = windowStart;
  while (curr <= windowEnd) {
    count++;
    const [y, m, d] = curr.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    curr = next.toISOString().slice(0, 10);
  }
  assert.strictEqual(count, 30);
});

test("Sales Sync: Normalizer filters cancelled orders, test orders, and missing variants", () => {
  const diagnostics: SyncDiagnostics = {
    cancelledOrdersCount: 0,
    testOrdersCount: 0,
    deletedVariantOrCustomItemCount: 0,
    ordersProcessed: 0,
    lineItemsProcessed: 0,
    variantsSynced: 0,
    durationMs: 0,
    shopTimezone: "America/New_York",
    historicalDays: 30,
    fallbackUsed: false,
  };

  const salesAggMap = new Map<string, number>();
  const windowStart = "2026-10-01";
  const windowEnd = "2026-10-29";

  // 1. Cancelled order
  const cancelledOrder: RawOrderNode = {
    id: "gid://shopify/Order/1",
    createdAt: "2026-10-15T14:00:00Z",
    cancelledAt: "2026-10-16T10:00:00Z",
    test: false,
    lineItems: {
      edges: [
        {
          node: {
            id: "gid://shopify/LineItem/1",
            currentQuantity: 5,
            variant: { id: "gid://shopify/ProductVariant/101" },
          },
        },
      ],
    },
  };
  normalizeOrderAndAggregate({
    order: cancelledOrder,
    shopTimezone: "America/New_York",
    windowStart,
    windowEnd,
    salesAggMap,
    diagnostics,
  });
  assert.strictEqual(diagnostics.cancelledOrdersCount, 1);
  assert.strictEqual(salesAggMap.size, 0);

  // 2. Test order
  const testOrder: RawOrderNode = {
    id: "gid://shopify/Order/2",
    createdAt: "2026-10-15T14:00:00Z",
    cancelledAt: null,
    test: true,
    lineItems: {
      edges: [
        {
          node: {
            id: "gid://shopify/LineItem/2",
            currentQuantity: 3,
            variant: { id: "gid://shopify/ProductVariant/101" },
          },
        },
      ],
    },
  };
  normalizeOrderAndAggregate({
    order: testOrder,
    shopTimezone: "America/New_York",
    windowStart,
    windowEnd,
    salesAggMap,
    diagnostics,
  });
  assert.strictEqual(diagnostics.testOrdersCount, 1);
  assert.strictEqual(salesAggMap.size, 0);

  // 3. Valid order with custom item (no variant id) + edited item
  const validOrder: RawOrderNode = {
    id: "gid://shopify/Order/3",
    createdAt: "2026-10-15T14:00:00Z",
    cancelledAt: null,
    test: false,
    lineItems: {
      edges: [
        {
          node: {
            id: "gid://shopify/LineItem/3a",
            currentQuantity: 4, // edited quantity
            variant: { id: "gid://shopify/ProductVariant/101" },
          },
        },
        {
          node: {
            id: "gid://shopify/LineItem/3b",
            currentQuantity: 2,
            variant: null, // deleted variant / custom line item
          },
        },
      ],
    },
  };
  normalizeOrderAndAggregate({
    order: validOrder,
    shopTimezone: "America/New_York",
    windowStart,
    windowEnd,
    salesAggMap,
    diagnostics,
  });

  assert.strictEqual(diagnostics.deletedVariantOrCustomItemCount, 1);
  assert.strictEqual(diagnostics.ordersProcessed, 1);
  assert.strictEqual(diagnostics.lineItemsProcessed, 2);

  const localDate = formatInTimeZone(
    new Date("2026-10-15T14:00:00Z"),
    "America/New_York",
  );
  const key = `gid://shopify/ProductVariant/101::${localDate}`;
  assert.strictEqual(salesAggMap.get(key), 4);
});
