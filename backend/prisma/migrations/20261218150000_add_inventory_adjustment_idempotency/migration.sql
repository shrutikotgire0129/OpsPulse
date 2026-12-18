-- Add nullable idempotency fields to preserve historical stock movements.
ALTER TABLE "StockMovement"
ADD COLUMN "idempotencyKey" VARCHAR(255),
ADD COLUMN "requestFingerprint" VARCHAR(64),
ADD COLUMN "onHandAfter" DECIMAL(19,4),
ADD COLUMN "availableAfter" DECIMAL(19,4);

-- Scope idempotency keys to an organization.
CREATE UNIQUE INDEX "StockMovement_organizationId_idempotencyKey_key"
ON "StockMovement"("organizationId", "idempotencyKey");
