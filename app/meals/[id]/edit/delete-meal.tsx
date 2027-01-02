"use client";

import { useActionState } from "react";
import page from "../../../(book)/book-page.module.css";
import styles from "../../../(book)/recipes/recipe-form.module.css";
import { removeMeal } from "./actions.ts";

export function DeleteMeal({ id }: { id: number }) {
  const [state, submit, isPending] = useActionState(removeMeal, {});
  return (
    <form action={submit} className={styles.form}>
      <p className={page.quiet}>
        The meal goes with its photos and comments, and cannot be brought back. The recipes stay in the book.
      </p>
      {state.message && (
        <p role="alert" className={styles.problem}>
          {state.message}
        </p>
      )}
      <input type="hidden" name="mealId" value={id} />
      {/* Opening this is the first step and the button inside the second, with or without scripts. */}
      <details className={styles.confirm}>
        <summary>Delete this meal</summary>
        <div className={styles.buttons}>
          <button disabled={isPending}>Delete for good</button>
        </div>
      </details>
    </form>
  );
}
