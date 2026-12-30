import type { ReactNode } from "react";
import styles from "./book-page.module.css";
import { CurrentLink } from "./current-link.tsx";

type Props = { title: string; arabicTitle: string | null; children: ReactNode };

/** A page of the book: a title, its Arabic form, and what follows. */
export function BookPage({ title, arabicTitle, children }: Props) {
  return (
    <main id="page" tabIndex={-1} className={styles.page}>
      <CurrentLink href="/" className={styles.back}>
        Back to contents
      </CurrentLink>
      <h1 dir="auto">{title}</h1>
      {arabicTitle && (
        <p className={styles.arabicTitle}>
          <span lang="ar" dir="rtl">{arabicTitle}</span>
        </p>
      )}
      {children}
    </main>
  );
}
