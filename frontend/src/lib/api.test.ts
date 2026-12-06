import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  apiDownload,
  apiRequest,
  setUnauthorizedHandler,
} from "./api";

function jsonResponse(
  payload: unknown,
  status = 200,
  headers?: HeadersInit,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...Object.fromEntries(new Headers(headers).entries()),
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe("apiRequest", () => {
  it("sends JSON requests with credentials and organization context", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: { id: "product-1" },
        meta: {},
      }),
    );

    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest<{ id: string }>("/api/v1/products", {
      method: "POST",
      organizationId: "org-1",
      body: { name: "Keyboard" },
    });

    expect(result).toEqual({ id: "product-1" });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe("http://localhost:4000/api/v1/products");
    expect(options.method).toBe("POST");
    expect(options.credentials).toBe("include");
    expect(options.body).toBe(JSON.stringify({ name: "Keyboard" }));

    const headers = new Headers(options.headers);
    expect(headers.get("Accept")).toBe("application/json");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-Organization-Id")).toBe("org-1");
  });

  it("returns data from a successful response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          success: true,
          data: [{ id: "customer-1" }],
          meta: {},
        }),
      ),
    );

    await expect(apiRequest("/api/v1/customers")).resolves.toEqual([
      { id: "customer-1" },
    ]);
  });

  it("converts API failures into ApiError with server details", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: {
              code: "FORBIDDEN",
              message: "Insufficient permissions",
              details: { permission: "reports:read" },
            },
            meta: { requestId: "request-123" },
          },
          403,
        ),
      ),
    );

    await expect(apiRequest("/api/v1/reports/sales")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "FORBIDDEN",
      message: "Insufficient permissions",
      details: { permission: "reports:read" },
      requestId: "request-123",
    });
  });

  it("calls the unauthorized handler for protected endpoints", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: "UNAUTHORIZED", message: "Sign in required" },
          },
          401,
        ),
      ),
    );

    await expect(apiRequest("/api/v1/orders")).rejects.toBeInstanceOf(ApiError);

    expect(handler).toHaveBeenCalledOnce();
  });

  it("does not call the unauthorized handler for auth endpoints", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: "UNAUTHORIZED", message: "Invalid credentials" },
          },
          401,
        ),
      ),
    );

    await expect(
      apiRequest("/api/v1/auth/login", { method: "POST" }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(handler).not.toHaveBeenCalled();
  });

  it("normalizes network failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    await expect(apiRequest("/api/v1/products")).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("preserves request cancellation errors", async () => {
    const abortError = new DOMException("Request aborted", "AbortError");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

    await expect(apiRequest("/api/v1/products")).rejects.toBe(abortError);
  });

  it("rejects malformed successful response payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ unexpected: true })),
    );

    await expect(apiRequest("/api/v1/products")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
      status: 200,
    });
  });

  it("downloads files and extracts the filename from Content-Disposition", async () => {


    const fetchMock = vi.fn().mockResolvedValue(
      new Response("report-data", {
        status: 200,
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="sales-report.csv"',
        },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);

    const result = await apiDownload(
      "/api/v1/reports/sales/export?format=csv",
      "org-1",
    );

    expect(result.filename).toBe("sales-report.csv");
    expect(await result.blob.text()).toBe("report-data");

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe(
      "http://localhost:4000/api/v1/reports/sales/export?format=csv",
    );
    expect(options.method).toBe("GET");
    expect(options.credentials).toBe("include");

    const headers = new Headers(options.headers);
    expect(headers.get("X-Organization-Id")).toBe("org-1");
    expect(headers.get("Accept")).toContain("application/pdf");
  });
});
