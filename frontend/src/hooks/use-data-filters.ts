"use client";

import { useCallback, useState } from "react";

type DataFilters = {
  page: number;
  limit: number;
  search: string;
  sortBy: string;
  sortOrder: "asc" | "desc";
};

export function useDataFilters<T extends DataFilters>(initialFilters: T) {
  const [filters, setFilters] = useState<T>(initialFilters);
  const [searchInput, setSearchInput] = useState("");

  const updateFilter = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: 1,
    }));
  }, []);

  const applySearch = useCallback(() => {
    setFilters((current) => ({
      ...current,
      search: searchInput.trim(),
      page: 1,
    }));
  }, [searchInput]);

  const clearFilters = useCallback(() => {
    setSearchInput("");
    setFilters(initialFilters);
  }, [initialFilters]);

  const updateSort = useCallback(
    (sortBy: T["sortBy"], sortOrder: T["sortOrder"]) => {
      setFilters((current) => ({
        ...current,
        sortBy,
        sortOrder,
        page: 1,
      }));
    },
    [],
  );

  return {
    filters,
    setFilters,
    searchInput,
    setSearchInput,
    updateFilter,
    applySearch,
    clearFilters,
    updateSort,
  };
}
