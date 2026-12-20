-- Add a dedicated provider order reference to payments.
ALTER TABLE "Payment"
ADD COLUMN "providerOrderReference" VARCHAR(255);

CREATE UNIQUE INDEX "Payment_provider_providerOrderReference_key"
ON "Payment"("provider", "providerOrderReference");

-- Preserve existing provider events while allowing unmatched events.

DROP INDEX "PaymentProviderEvent_organizationId_provider_eventId_key";

ALTER TABLE "PaymentProviderEvent"
ALTER COLUMN "organizationId" DROP NOT NULL,
ALTER COLUMN "paymentId" DROP NOT NULL;

ALTER TABLE "PaymentProviderEvent"
ADD COLUMN "providerOrderReference" VARCHAR(255),
ADD COLUMN "providerPaymentReference" VARCHAR(255),
ADD COLUMN "providerRefundReference" VARCHAR(255),
ADD COLUMN "amountMinor" BIGINT,
ADD COLUMN "currencyCode" CHAR(3);

-- Provider event IDs are globally unique within a provider.
CREATE UNIQUE INDEX "PaymentProviderEvent_provider_eventId_key"
ON "PaymentProviderEvent"("provider", "eventId");

-- Support event reconciliation using provider references.
CREATE INDEX "PaymentProviderEvent_provider_providerOrderReference_idx"
ON "PaymentProviderEvent"("provider", "providerOrderReference");

CREATE INDEX "PaymentProviderEvent_provider_providerPaymentReference_idx"
ON "PaymentProviderEvent"("provider", "providerPaymentReference");

CREATE INDEX "PaymentProviderEvent_provider_providerRefundReference_idx"
ON "PaymentProviderEvent"("provider", "providerRefundReference");

-- An event is either unmatched or associated with both tenant and payment.
ALTER TABLE "PaymentProviderEvent"
ADD CONSTRAINT "PaymentProviderEvent_optional_payment_association_check"
CHECK (
    ("organizationId" IS NULL AND "paymentId" IS NULL)
    OR
    ("organizationId" IS NOT NULL AND "paymentId" IS NOT NULL)
);

-- Preserve existing payload hash and required-field integrity checks.
