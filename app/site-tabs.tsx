"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./site-tabs.module.css";

const isUnder = (pathname: string, ...places: string[]) =>
  places.some((place) => pathname === place || pathname.startsWith(`${place}/`));

const isInMeals = (pathname: string) => isUnder(pathname, "/meals");
const isInBook = (pathname: string) => pathname === "/" || isUnder(pathname, "/recipes", "/people");

/** The two parts of the site, for whoever may see both. Other pages, such as the admin's, have Home instead. */
export function SiteTabs() {
  const pathname = usePathname();
  const tabs = [
    { name: "Recipes", href: "/", isOpen: isInBook(pathname) },
    { name: "Meals", href: "/meals", isOpen: isInMeals(pathname) },
  ];
  if (!tabs.some(({ isOpen }) => isOpen)) return null;
  return (
    <nav aria-label="Parts of the site" className={styles.tabs}>
      {tabs.map(({ name, href, isOpen }) => (
        <Link
          key={href}
          href={href}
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
