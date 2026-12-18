-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 10,
    "emailAlertsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inAppAlertsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "alertEmailRecipient" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DailySalesAggregate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "unitsSold" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "InventorySnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "totalAvailable" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "CurrentInventory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "locationName" TEXT NOT NULL,
    "available" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "SalesSyncState" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL,
    "lastSyncedAt" DATETIME,
    "lastError" TEXT,
    "windowStart" TEXT,
    "windowEnd" TEXT,
    "diagnosticsJson" TEXT
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LowStockAlert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "available" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 10,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "productTitle" TEXT,
    "variantTitle" TEXT,
    "sku" TEXT,
    "locationName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME
);
INSERT INTO "new_LowStockAlert" ("available", "createdAt", "id", "inventoryItemId", "locationId", "locationName", "productTitle", "resolvedAt", "shop", "sku", "status", "threshold", "variantTitle") SELECT "available", "createdAt", "id", "inventoryItemId", "locationId", "locationName", "productTitle", "resolvedAt", "shop", "sku", "status", "threshold", "variantTitle" FROM "LowStockAlert";
DROP TABLE "LowStockAlert";
ALTER TABLE "new_LowStockAlert" RENAME TO "LowStockAlert";
CREATE INDEX "LowStockAlert_shop_inventoryItemId_locationId_status_idx" ON "LowStockAlert"("shop", "inventoryItemId", "locationId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "AppSettings_shop_key" ON "AppSettings"("shop");

-- CreateIndex
CREATE INDEX "DailySalesAggregate_shop_date_idx" ON "DailySalesAggregate"("shop", "date");

-- CreateIndex
CREATE INDEX "DailySalesAggregate_shop_variantId_idx" ON "DailySalesAggregate"("shop", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "DailySalesAggregate_shop_variantId_date_key" ON "DailySalesAggregate"("shop", "variantId", "date");

-- CreateIndex
CREATE INDEX "InventorySnapshot_shop_date_idx" ON "InventorySnapshot"("shop", "date");

-- CreateIndex
CREATE UNIQUE INDEX "InventorySnapshot_shop_variantId_date_key" ON "InventorySnapshot"("shop", "variantId", "date");

-- CreateIndex
CREATE INDEX "CurrentInventory_shop_variantId_idx" ON "CurrentInventory"("shop", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "CurrentInventory_shop_variantId_locationId_key" ON "CurrentInventory"("shop", "variantId", "locationId");
