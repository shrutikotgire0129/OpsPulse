-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('IN', 'OUT', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "onHand" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "reserved" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "reorderLevel" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(19,4) NOT NULL,
    "reason" VARCHAR(150) NOT NULL,
    "referenceType" VARCHAR(50),
    "referenceId" VARCHAR(100),
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- Add inventory quantity constraints
ALTER TABLE "InventoryItem"
ADD CONSTRAINT "InventoryItem_onHand_nonnegative_check"
CHECK ("onHand" >= 0);

ALTER TABLE "InventoryItem"
ADD CONSTRAINT "InventoryItem_reserved_nonnegative_check"
CHECK ("reserved" >= 0);

ALTER TABLE "InventoryItem"
ADD CONSTRAINT "InventoryItem_reserved_not_above_onHand_check"
CHECK ("reserved" <= "onHand");

ALTER TABLE "InventoryItem"
ADD CONSTRAINT "InventoryItem_reorderLevel_nonnegative_check"
CHECK ("reorderLevel" >= 0);

-- Stock movement quantities are signed deltas:
-- IN > 0, OUT < 0, ADJUSTMENT <> 0
ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_quantity_direction_check"
CHECK (
    ("type" = 'IN' AND "quantity" > 0)
    OR ("type" = 'OUT' AND "quantity" < 0)
    OR ("type" = 'ADJUSTMENT' AND "quantity" <> 0)
);

-- CreateIndex
CREATE INDEX "InventoryItem_organizationId_productId_idx" ON "InventoryItem"("organizationId", "productId");

-- CreateIndex
CREATE INDEX "InventoryItem_organizationId_onHand_idx" ON "InventoryItem"("organizationId", "onHand");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_id_organizationId_key" ON "InventoryItem"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_productId_organizationId_key" ON "InventoryItem"("productId", "organizationId");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_createdAt_idx" ON "StockMovement"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_inventoryItemId_createdAt_idx" ON "StockMovement"("inventoryItemId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_type_createdAt_idx" ON "StockMovement"("organizationId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_referenceType_referenceId_idx" ON "StockMovement"("referenceType", "referenceId");

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_inventoryItemId_organizationId_fkey" FOREIGN KEY ("inventoryItemId", "organizationId") REFERENCES "InventoryItem"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
