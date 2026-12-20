import { Buffer } from "node:buffer";

import { env } from "../../config/env.js";

const RAZORPAY_API_BASE_URL = "https://api.razorpay.com/v1";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_SAFE_AMOUNT_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

export interface RazorpayOrderInput {
  amountMinor: bigint;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrder {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: "INR";
  receipt: string;
  status: "created" | "attempted" | "paid";
  attempts: number;
  created_at: number;
}

export interface RazorpayClientOptions {
  keyId: string;
  keySecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface RazorpayErrorResponse {
  error?: {
    code?: string;
    description?: string;
    field?: string;
    source?: string;
    step?: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  };
}

export class RazorpayError extends Error {
  readonly status: number | undefined;
  readonly code: string | undefined;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
    } = {},
  ) {
    super(message);
    this.name = "RazorpayError";
    this.status = options.status;
    this.code = options.code;
  }
}

function validateCredentials(keyId: string, keySecret: string): void {
  if (!keyId.startsWith("rzp_test_")) {
    throw new RazorpayError(
      "Only Razorpay test-mode credentials are permitted.",
    );
  }

  if (!keySecret.trim()) {
    throw new RazorpayError("Razorpay API credentials are not configured.");
  }
}

function validateOrderInput(input: RazorpayOrderInput): void {
  if (input.amountMinor <= 0n) {
    throw new RazorpayError("Razorpay order amount must be positive.");
  }

  if (input.amountMinor > MAX_SAFE_AMOUNT_MINOR) {
    throw new RazorpayError(
      "Razorpay order amount exceeds the supported integer range.",
    );
  }

  if (!input.receipt.trim() || input.receipt.length > 40) {
    throw new RazorpayError(
      "Razorpay receipt must contain between 1 and 40 characters.",
    );
  }

  if (input.notes && Object.keys(input.notes).length > 15) {
    throw new RazorpayError("Razorpay supports at most 15 order notes.");
  }

  if (
    input.notes &&
    Object.entries(input.notes).some(
      ([key, value]) =>
        !key.trim() ||
        key.length > 256 ||
        typeof value !== "string" ||
        value.length > 256,
    )
  ) {
    throw new RazorpayError("Razorpay order notes contain invalid values.");
  }
}

function isRazorpayOrder(value: unknown): value is RazorpayOrder {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const order = value as Record<string, unknown>;

  return (
    typeof order.id === "string" &&
    /^order_[A-Za-z0-9]+$/.test(order.id) &&
    order.entity === "order" &&
    typeof order.amount === "number" &&
    Number.isSafeInteger(order.amount) &&
    order.amount > 0 &&
    typeof order.amount_paid === "number" &&
    Number.isSafeInteger(order.amount_paid) &&
    order.amount_paid >= 0 &&
    typeof order.amount_due === "number" &&
    Number.isSafeInteger(order.amount_due) &&
    order.amount_due >= 0 &&
    order.amount_paid + order.amount_due === order.amount &&
    order.currency === "INR" &&
    typeof order.receipt === "string" &&
    ["created", "attempted", "paid"].includes(String(order.status)) &&
    typeof order.attempts === "number" &&
    Number.isSafeInteger(order.attempts) &&
    order.attempts >= 0 &&
    typeof order.created_at === "number" &&
    Number.isSafeInteger(order.created_at) &&
    order.created_at > 0
  );
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new RazorpayError(
      "Razorpay returned an invalid response.",
      { status: response.status },
    );
  }
}

function getProviderError(
  payload: unknown,
  status: number,
): RazorpayError {
  const response = payload as RazorpayErrorResponse | null;
  const providerError = response?.error;

  const allowedCode =
    typeof providerError?.code === "string" &&
    /^[A-Z0-9_]{1,100}$/.test(providerError.code)
      ? providerError.code
      : undefined;

  return new RazorpayError(
    "Razorpay rejected the API request.",
    {
      status,
      code: allowedCode,
    },
  );
}

export class RazorpayClient {
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: RazorpayClientOptions) {
    validateCredentials(options.keyId, options.keySecret);

    this.keyId = options.keyId;
    this.keySecret = options.keySecret;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

    if (
      !Number.isInteger(this.timeoutMs) ||
      this.timeoutMs < 1 ||
      this.timeoutMs > 120_000
    ) {
      throw new RazorpayError("Invalid Razorpay request timeout.");
    }
  }

  async createOrder(input: RazorpayOrderInput): Promise<RazorpayOrder> {
    validateOrderInput(input);

    const amount = Number(input.amountMinor);

    if (!Number.isSafeInteger(amount)) {
      throw new RazorpayError(
        "Razorpay order amount cannot be represented safely.",
      );
    }

    const requestBody = {
      amount,
      currency: "INR",
      receipt: input.receipt,
      ...(input.notes ? { notes: input.notes } : {}),
    };

    const authorization = Buffer.from(
      `${this.keyId}:${this.keySecret}`,
      "utf8",
    ).toString("base64");

    let response: Response;

    try {
      response = await this.fetchImpl(
        `${RAZORPAY_API_BASE_URL}/orders`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${authorization}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(this.timeoutMs),
        },
      );
    } catch {
      throw new RazorpayError(
        "Unable to reach Razorpay. The provider request may have an unknown outcome.",
      );
    }

    const payload = await parseJson(response);

    if (!response.ok) {
      throw getProviderError(payload, response.status);
    }

    if (!isRazorpayOrder(payload)) {
      throw new RazorpayError(
        "Razorpay returned an unexpected order response.",
        { status: response.status },
      );
    }

    if (
      payload.amount !== amount ||
      payload.currency !== "INR" ||
      payload.receipt !== input.receipt
    ) {
      throw new RazorpayError(
        "Razorpay returned an order that does not match the requested amount or currency.",
      );
    }

    return payload;
  }
}

export function createRazorpayClient(): RazorpayClient {
  const keyId = env.RAZORPAY_KEY_ID;
  const keySecret = env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new RazorpayError(
      "Razorpay test-mode API credentials are not configured.",
    );
  }

  return new RazorpayClient({
    keyId,
    keySecret,
  });
}
