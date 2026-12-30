import type { ReactNode } from "react";
import styles from "./message.module.css";

/** A page that has only a heading and a sentence. */
export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="page" tabIndex={-1} className={`book ${styles.message}`}>
      <h1>{title}</h1>
      <p>{children}</p>
    </main>
  );
}
