"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useFilters } from "./use-filters.ts";

type Props = { href: string; className: string | undefined; children: ReactNode };

/** A link within the book. It keeps the filters, and is marked when its page is the one open. */
export function CurrentLink({ href, className, children }: Props) {
  const isCurrent = usePathname() === href;
  const { query } = useFilters();
  // Fetching ahead would send one request for every line in the contents.
  return (
    <Link href={`${href}${query}`} className={className} prefetch={false} aria-current={isCurrent ? "page" : undefined}>
      {children}
    </Link>
  );
}
