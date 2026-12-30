"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Clears the filters and leaves the open page open. */
export function ShowAllLink({ className }: { className: string | undefined }) {
  return (
    <Link href={usePathname()} scroll={false} prefetch={false} className={className}>
      Show all recipes
    </Link>
  );
}
