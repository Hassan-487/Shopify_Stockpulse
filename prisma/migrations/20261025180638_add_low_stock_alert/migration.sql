-- CreateTable
CREATE TABLE "LowStockAlert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "available" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 10,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "productTitle" TEXT,
    "variantTitle" TEXT,
    "sku" TEXT,
    "locationName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME
);

-- CreateIndex
CREATE INDEX "LowStockAlert_shop_inventoryItemId_locationId_status_idx" ON "LowStockAlert"("shop", "inventoryItemId", "locationId", "status");
