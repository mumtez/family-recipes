"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useFilters } from "./use-filters.ts";

type Props = { href: string; className?: string | undefined; newTab?: boolean; children: ReactNode };

/** A link within the book. It keeps the filters, and is marked when its page is the one open. */
export function CurrentLink({ href, className, newTab = false, children }: Props) {
  const isCurrent = usePathname() === href;
  const { query } = useFilters();
  // Fetching ahead would send one request for every line in the contents.
  return (
    <Link
      href={`${href}${query}`}
      className={className}
      target={newTab ? "_blank" : undefined}
      prefetch={false}
      aria-current={isCurrent ? "page" : undefined}
    >
      {children}
    </Link>
  );
}
