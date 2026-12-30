import type { ReactNode } from "react";
import styles from "./book.module.css";
import { Contents } from "./contents.tsx";

/** The contents beside the open page. On phones only one of the two shows. */
export default function BookLayout({ contents, children }: { contents: ReactNode; children: ReactNode }) {
  return (
    <div className={`book ${styles.spread}`}>
      <Contents>{contents}</Contents>
      {children}
    </div>
  );
}
