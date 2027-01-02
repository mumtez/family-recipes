"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFilters } from "./(book)/use-filters.ts";
import styles from "./site-tabs.module.css";

const isUnder = (pathname: string, ...places: string[]) =>
  places.some((place) => pathname === place || pathname.startsWith(`${place}/`));

const isInMeals = (pathname: string) => isUnder(pathname, "/meals");
const isInBook = (pathname: string) => pathname === "/" || isUnder(pathname, "/recipes", "/people");

/** The two parts of the site, for whoever may see both. Other pages, such as the admin's, have Home instead. */
export function SiteTabs() {
  const pathname = usePathname();
  // As every link in the book does, the way back to the contents keeps the filters.
  const { query } = useFilters();
  const tabs = [
    { name: "Recipes", href: "/", query, isOpen: isInBook(pathname) },
    { name: "Meals", href: "/meals", query: "", isOpen: isInMeals(pathname) },
  ];
  if (!tabs.some(({ isOpen }) => isOpen)) return null;
  return (
    <nav aria-label="Parts of the site" className={styles.tabs}>
      {tabs.map(({ name, href, query, isOpen }) => (
        <Link
          key={href}
          href={`${href}${query}`}
          prefetch={false}
          aria-current={pathname === href ? "page" : isOpen ? "true" : undefined}
          className={styles.tab}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
