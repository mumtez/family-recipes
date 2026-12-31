"use client";

import { useActionState } from "react";
import form from "../../../../sign-in/sign-in.module.css";
import { writeComment } from "./actions.ts";
import styles from "./comments.module.css";

export function NewComment({ recipeId }: { recipeId: number }) {
  const [state, action, isPending] = useActionState(writeComment, {});
  return (
    <form action={action} className={`${form.form} ${styles.form}`}>
      <input type="hidden" name="recipeId" value={recipeId} />
      <label htmlFor="new-comment">Add a comment</label>
      <textarea id="new-comment" name="text" rows={3} dir="auto" defaultValue={state.text} required />
      <button disabled={isPending}>Add comment</button>
      <p role="status">{state.done}</p>
    </form>
  );
}
