import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useDataFilters } from "./use-data-filters";

type TestFilters = {
  page: number;
  limit: number;
  search: string;
  sortBy: string;
  sortOrder: "asc" | "desc";
};

const initialFilters: TestFilters = {
  page: 3,
  limit: 10,
  search: "",
  sortBy: "createdAt",
  sortOrder: "desc",
};

describe("useDataFilters", () => {
  it("initializes filters and search input", () => {
    const { result } = renderHook(() => useDataFilters(initialFilters));

    expect(result.current.filters).toEqual(initialFilters);
    expect(result.current.searchInput).toBe("");
  });

  it("trims search input and resets pagination when applying search", () => {
    const { result } = renderHook(() => useDataFilters(initialFilters));

    act(() => {
      result.current.setSearchInput("  laptop  ");
    });

    act(() => {
      result.current.applySearch();
    });

    expect(result.current.filters.search).toBe("laptop");
    expect(result.current.filters.page).toBe(1);
  });

  it("updates a filter and resets pagination", () => {
    const { result } = renderHook(() => useDataFilters(initialFilters));

    act(() => {
      result.current.updateFilter("limit", 25);
    });

    expect(result.current.filters.limit).toBe(25);
    expect(result.current.filters.page).toBe(1);
  });

  it("updates sorting and resets pagination", () => {
    const { result } = renderHook(() => useDataFilters(initialFilters));

    act(() => {
      result.current.updateSort("name", "asc");
    });

    expect(result.current.filters.sortBy).toBe("name");
    expect(result.current.filters.sortOrder).toBe("asc");
    expect(result.current.filters.page).toBe(1);
  });

  it("clears search input and restores initial filters", () => {
    const { result } = renderHook(() => useDataFilters(initialFilters));

    act(() => {
      result.current.setSearchInput("keyboard");
      result.current.updateFilter("limit", 50);
    });

    act(() => {
      result.current.clearFilters();
    });

    expect(result.current.searchInput).toBe("");
    expect(result.current.filters).toEqual(initialFilters);
  });
});
