"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { siteName } from "../site-name.ts";
import styles from "./contents.module.css";
import { CurrentLink } from "./current-link.tsx";

/**
 * The contents are the main thing on the home page and navigation everywhere else.
 * It stays one element, so the list keeps its scroll position as recipes are opened.
 */
export function ContentsPane({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const pane = useRef<HTMLDivElement>(null);
  const wasUsed = useRef(false);

  // Opening a page makes the list again, which drops the keyboard focus. Put it back on the line opened.
  useEffect(() => {
    if (wasUsed.current && document.activeElement === document.body) {
      pane.current?.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true });
    }
    wasUsed.current = false;
  }, [pathname]);

  return (
    <div
      ref={pane}
      onClick={() => (wasUsed.current = true)}
      role={isHome ? "main" : "navigation"}
      aria-label="Contents"
      className={isHome ? styles.pane : `${styles.pane} ${styles.beside}`}
    >
      {!isHome && (
        <a href="#page" className={styles.skip}>
          Skip the contents
        </a>
      )}
      {isHome ? (
        <h1>{siteName.full}</h1>
      ) : (
        <p className={styles.title}>
          <CurrentLink href="/">{siteName.full}</CurrentLink>
        </p>
      )}
      {children}
    </div>
  );
}
