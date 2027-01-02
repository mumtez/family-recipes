"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./account-control.module.css";

/**
 * The way back from pages outside the book. Pages of the book have their own, which keeps the filters,
 * and meals have the tabs, for whoever gets those.
 */
export function HomeLink({ hasTabs }: { hasTabs: boolean }) {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/recipes/") || pathname.startsWith("/people/")) return null;
  if (hasTabs && (pathname === "/meals" || pathname.startsWith("/meals/"))) return null;
  return (
    <Link href="/" prefetch={false} className={`${styles.plain} ${styles.home}`}>
      Home
    </Link>
  );
}
