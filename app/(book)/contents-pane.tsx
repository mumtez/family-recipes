"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./contents.module.css";

/**
 * The contents are the main thing on the home page and navigation everywhere else.
 * It stays one element, so the list keeps its scroll position as recipes are opened.
 */
export function ContentsPane({ children }: { children: ReactNode }) {
  const isHome = usePathname() === "/";
  return (
    <div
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
        <h1>Our family’s recipes</h1>
      ) : (
        <p className={styles.title}>
          <Link href="/">Our family’s recipes</Link>
        </p>
      )}
      {children}
    </div>
  );
}
