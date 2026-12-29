import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api";
import { useCategories, type CategoriesResponse } from "@/hooks/use-categories";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

const mockedApiRequest = vi.mocked(apiRequest);

const categoriesResponse: CategoriesResponse = {
  items: [
    {
      id: "category-1",
      organizationId: "org-1",
      name: "Electronics",
      slug: "electronics",
      description: "Electronic products",
      parentId: null,
      createdAt: "2026-12-28T10:00:00.000Z",
      updatedAt: "2026-12-28T10:00:00.000Z",
      parent: null,
      _count: {
        children: 2,
        products: 15,
      },
    },
    {
      id: "category-2",
      organizationId: "org-1",
      name: "Accessories",
      slug: "accessories",
      description: null,
      parentId: "category-1",
      createdAt: "2026-12-28T10:00:00.000Z",
      updatedAt: "2026-12-28T10:00:00.000Z",
      parent: {
        id: "category-1",
        name: "Electronics",
        slug: "electronics",
      },
      _count: {
        children: 0,
        products: 5,
      },
    },
  ],
  pagination: {
    page: 1,
    limit: 100,
    total: 2,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
};

describe("useCategories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("returns loading without an organization and does not fetch", () => {
    const { result } = renderHook(() => useCategories(null));

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).not.toHaveBeenCalled();
    expect(typeof result.current.retry).toBe("function");
  });

  it("fetches categories with the expected organization and pagination", async () => {
    mockedApiRequest.mockResolvedValueOnce(categoriesResponse);

    const { result } = renderHook(() => useCategories("org-1"));

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledWith(
      "/api/v1/categories?page=1&limit=100",
      {
        organizationId: "org-1",
      },
    );

    if (result.current.status === "success") {
      expect(result.current.data).toEqual(categoriesResponse);
      expect(result.current.data.items).toHaveLength(2);
      expect(result.current.data.items[1].parent?.name).toBe("Electronics");
    }
  });

  it("returns an API error with its original message, code and status", async () => {
    mockedApiRequest.mockRejectedValueOnce(
      new ApiError(403, "FORBIDDEN", "You cannot view categories."),
    );

    const { result } = renderHook(() => useCategories("org-1"));

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "You cannot view categories.",
        code: "FORBIDDEN",
        status: 403,
      });
    }
  });

  it("normalizes unexpected errors", async () => {
    mockedApiRequest.mockRejectedValueOnce(
      new Error("Network unavailable"),
    );

    const { result } = renderHook(() => useCategories("org-1"));

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Network unavailable",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    }
  });

  it("uses the fallback message for non-Error rejection values", async () => {
    mockedApiRequest.mockRejectedValueOnce("unexpected failure");

    const { result } = renderHook(() => useCategories("org-1"));

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    if (result.current.status === "error") {
      expect(result.current.error).toEqual({
        message: "Unable to load categories.",
        code: "UNKNOWN_ERROR",
        status: 0,
      });
    }
  });

  it("retries the request when retry is called", async () => {
    mockedApiRequest
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockResolvedValueOnce(categoriesResponse);

    const { result } = renderHook(() => useCategories("org-1"));

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });

    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    expect(mockedApiRequest).toHaveBeenCalledTimes(2);

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/categories?page=1&limit=100",
      {
        organizationId: "org-1",
      },
    );
  });

  it("switches organization and fetches the new organization's categories", async () => {
    const org2Response: CategoriesResponse = {
      ...categoriesResponse,
      items: [
        {
          ...categoriesResponse.items[0],
          id: "category-org-2",
          organizationId: "org-2",
          name: "Office Supplies",
          slug: "office-supplies",
        },
      ],
      pagination: {
        ...categoriesResponse.pagination,
        total: 1,
      },
    };

    mockedApiRequest
      .mockResolvedValueOnce(categoriesResponse)
      .mockResolvedValueOnce(org2Response);

    const { result, rerender } = renderHook(
      ({ organizationId }) => useCategories(organizationId),
      {
        initialProps: {
          organizationId: "org-1" as string | null,
        },
      },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    rerender({ organizationId: "org-2" });

    await waitFor(() => {
      expect(result.current.status).toBe("success");

      if (result.current.status === "success") {
        expect(result.current.data.items[0].name).toBe("Office Supplies");
        expect(result.current.data.items[0].organizationId).toBe("org-2");
      }
    });

    expect(mockedApiRequest).toHaveBeenNthCalledWith(
      2,
      "/api/v1/categories?page=1&limit=100",
      {
        organizationId: "org-2",
      },
    );
  });

  it("does not expose the previous organization's data while switching", async () => {
    let resolveOrg2!: (value: CategoriesResponse) => void;

    mockedApiRequest
      .mockResolvedValueOnce(categoriesResponse)
      .mockImplementationOnce(
        () =>
          new Promise<CategoriesResponse>((resolve) => {
            resolveOrg2 = resolve;
          }),
      );

    const { result, rerender } = renderHook(
      ({ organizationId }) => useCategories(organizationId),
      {
        initialProps: {
          organizationId: "org-1" as string | null,
        },
      },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    rerender({ organizationId: "org-2" });

    expect(result.current.status).toBe("loading");

    await act(async () => {
      resolveOrg2({
        ...categoriesResponse,
        items: [],
        pagination: {
          ...categoriesResponse.pagination,
          total: 0,
        },
      });
    });

    await waitFor(() => {
      expect(result.current.status).toBe("success");

      if (result.current.status === "success") {
        expect(result.current.data.items).toEqual([]);
      }
    });
  });

  it("ignores a stale response after switching organizations", async () => {
    let resolveOrg1!: (value: CategoriesResponse) => void;

    mockedApiRequest
      .mockImplementationOnce(
        () =>
          new Promise<CategoriesResponse>((resolve) => {
            resolveOrg1 = resolve;
          }),
      )
      .mockResolvedValueOnce({
        ...categoriesResponse,
        items: [
          {
            ...categoriesResponse.items[0],
            organizationId: "org-2",
            name: "Office Supplies",
          },
        ],
      });

    const { result, rerender } = renderHook(
      ({ organizationId }) => useCategories(organizationId),
      {
        initialProps: {
          organizationId: "org-1" as string | null,
        },
      },
    );

    rerender({ organizationId: "org-2" });

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    await act(async () => {
      resolveOrg1(categoriesResponse);
    });

    expect(result.current.status).toBe("success");

    if (result.current.status === "success") {
      expect(result.current.data.items[0].name).toBe("Office Supplies");
      expect(result.current.data.items[0].organizationId).toBe("org-2");
    }
  });

  it("stops fetching when the organization becomes null", async () => {
    mockedApiRequest.mockResolvedValueOnce(categoriesResponse);

    const { result, rerender } = renderHook(
      ({ organizationId }) => useCategories(organizationId),
      {
        initialProps: {
          organizationId: "org-1" as string | null,
        },
      },
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });

    rerender({ organizationId: null });

    expect(result.current.status).toBe("loading");
    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });

  it("ignores a response when the component unmounts", async () => {
    let resolveRequest!: (value: CategoriesResponse) => void;

    mockedApiRequest.mockImplementationOnce(
      () =>
        new Promise<CategoriesResponse>((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const { unmount } = renderHook(() => useCategories("org-1"));

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);

    unmount();

    await act(async () => {
      resolveRequest(categoriesResponse);
    });

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
  });
});
