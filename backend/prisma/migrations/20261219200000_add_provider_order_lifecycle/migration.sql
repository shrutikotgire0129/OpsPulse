CREATE TYPE "ProviderOrderStatus" AS ENUM (
    'NOT_STARTED',
    'CREATING',
    'CREATED',
    'UNKNOWN',
    'FAILED'
);

ALTER TABLE "Payment"
ADD COLUMN "providerOrderStatus" "ProviderOrderStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN "providerOrderAttemptedAt" TIMESTAMP(3);
