"use client";

import { useActionState, useEffect, useRef } from "react";
import styles from "../../../photos/photos.module.css";
import { removePersonPhoto } from "./actions.ts";

export function RemovePersonPhoto({ personId, hasPhoto }: { personId: number; hasPhoto: boolean }) {
  const [state, remove, isPending] = useActionState(removePersonPhoto, {});
  const answer = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone, and the keyboard would start again at the top of the page.
  useEffect(() => {
    if (state.done || state.problem) answer.current?.focus();
  }, [state]);

  return (
    <>
      {hasPhoto && (
        <details className={styles.remove}>
          <summary>Remove</summary>
          <form action={remove}>
            <input type="hidden" name="personId" value={personId} />
            <p>Remove this photo for good?</p>
            <button disabled={isPending} className={styles.button}>
              Remove photo
            </button>
          </form>
        </details>
      )}
      <p ref={answer} role="status" tabIndex={-1} className={state.problem ? styles.problem : styles.status}>
        {state.problem ?? (hasPhoto ? "" : state.done)}
      </p>
    </>
  );
}
