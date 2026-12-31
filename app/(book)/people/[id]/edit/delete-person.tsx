"use client";

import { useActionState } from "react";
import type { RecipeCounts } from "#lib/queries/people.ts";
import { DAYS_IN_TRASH } from "#lib/trash-rules.ts";
import page from "../../../book-page.module.css";
import styles from "../../../recipes/recipe-form.module.css";
import { removePerson } from "./actions.ts";

const recipesIn = (count: number, place: string) =>
  count > 0 && `${count} ${count === 1 ? "recipe" : "recipes"} in the ${place}`;

/** The way to delete someone, or the reason why that cannot be done. */
export function DeletePerson({ id, name, recipes }: { id: number; name: string; recipes: RecipeCounts }) {
  const [state, submit, isPending] = useActionState(removePerson, {});
  // Someone may have given them a recipe since the page was opened.
  const { inBook, inTrash } = state.recipes ?? recipes;
  if (inBook + inTrash > 0) {
    const count = [recipesIn(inBook, "book"), recipesIn(inTrash, "trash")].filter(Boolean).join(" and ");
    return (
      <p className={page.quiet} role={state.recipes ? "alert" : undefined}>
        <bdi>{name}</bdi> has {count}, and every recipe needs someone it comes from.
        {inBook > 0 && " Edit each recipe, drafts too, and choose someone else first."}
        {inTrash > 0 && 
          ` A recipe leaves the trash for good after ${DAYS_IN_TRASH} days, or you can restore it and choose someone else.`}
      </p>
    );
  }
  return (
    <form action={submit} className={styles.form}>
      <p className={page.quiet}>
        No recipe comes from <bdi>{name}</bdi>. Deleting removes the names and the story for good.
      </p>
      {state.message && (
        <p role="alert" className={styles.problem}>
          {state.message}
        </p>
      )}
      <input type="hidden" name="personId" value={id} />
      {/* Opening this is the first step and the button inside the second, with or without scripts. */}
      <details className={styles.confirm}>
        <summary>Delete this person</summary>
        <div className={styles.buttons}>
          <button disabled={isPending}>Delete for good</button>
        </div>
      </details>
    </form>
  );
}
