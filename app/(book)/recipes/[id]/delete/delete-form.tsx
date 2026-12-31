"use client";

import { useActionState } from "react";
import { DAYS_IN_TRASH } from "#lib/trash-rules.ts";
import { removeRecipe } from "./actions.ts";
import styles from "./delete.module.css";

/** Opening this is the first step and the button inside the second, with or without scripts. */
export function DeleteForm({ recipeId }: { recipeId: number }) {
  const [, remove, isPending] = useActionState(removeRecipe, null);
  return (
    <details className={styles.delete}>
      <summary>Delete this recipe</summary>
      <form action={remove}>
        <input type="hidden" name="recipeId" value={recipeId} />
        <p>{`It disappears for everyone at once. The admin can bring it back for ${DAYS_IN_TRASH} days.`}</p>
        <button disabled={isPending}>Delete recipe</button>
      </form>
    </details>
  );
}
