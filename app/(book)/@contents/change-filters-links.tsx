"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { filterQuery } from "#lib/filters.ts";
import { useFilters } from "../use-filters.ts";

type Props = { className: string | undefined };

/** Clears the filters, but not the order, and leaves the open page open. */
export function ShowAllLink({ className }: Props) {
  const { filters } = useFilters();
  return (
    <Link href={`${usePathname()}${filterQuery({ sort: filters.sort })}`} scroll={false} prefetch={false} className={className}>
      Show all recipes
    </Link>
  );
}

/** Puts the contents back in their usual order, and keeps the filters. */
export function SortByCategoryLink({ className }: Props) {
  const { filters } = useFilters();
  return (
    <Link href={`${usePathname()}${filterQuery({ ...filters, sort: undefined })}`} scroll={false} prefetch={false} className={className}>
      Sort by category
    </Link>
  );
}
