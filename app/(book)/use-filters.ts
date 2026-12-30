"use client";

import { useSearchParams } from "next/navigation";
import { filterQuery, readFilters } from "#lib/filters.ts";

/** The filters in the address now, and the same as the end of an address. */
export function useFilters() {
  const filters = readFilters(new URLSearchParams(useSearchParams()));
  return { filters, query: filterQuery(filters) };
}
