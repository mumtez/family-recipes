"use client";

import { useActionState, useEffect, useRef } from "react";
import form from "../../../../sign-in/sign-in.module.css";
import { changeComment, writeComment, type WriteState } from "./actions.ts";
import styles from "./comments.module.css";

type FieldProps = { id: string; label: string; state: WriteState; text?: string };

function TextField({ id, label, state, text }: FieldProps) {
  return (
    <>
      {state.problem && (
        <p className={form.problem} role="alert">
          {state.problem}
        </p>
      )}
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name="text"
        rows={3}
        dir="auto"
        defaultValue={state.text ?? text}
        required
        // Before scripts load the answer is a new page, and this is far down it.
        autoFocus={state.problem !== undefined}
      />
    </>
  );
}

export function NewComment({ recipeId }: { recipeId: number }) {
  const [state, action, isPending] = useActionState(writeComment, {});
  return (
    <form action={action} className={`${form.form} ${styles.form}`}>
      <input type="hidden" name="recipeId" value={recipeId} />
      <TextField id="new-comment" label="Add a comment" state={state} />
      <button disabled={isPending}>Add comment</button>
      <p role="status">{state.done}</p>
    </form>
  );
}

export function EditComment({ id, text }: { id: number; text: string }) {
  const [state, action, isPending] = useActionState(changeComment, {});
  const details = useRef<HTMLDetailsElement>(null);

  // Closing hides the button that was pressed, so the keyboard goes back to where this was opened.
  useEffect(() => {
    if (!state.done || !details.current) return;
    details.current.open = false;
    details.current.querySelector("summary")?.focus();
  }, [state]);

  return (
    <>
      <details ref={details} name={`comment-${id}`} open={state.problem !== undefined}>
        <summary>Edit</summary>
        <form action={action} className={`${form.form} ${styles.form}`}>
          <input type="hidden" name="commentId" value={id} />
          <TextField id={`comment-${id}`} label="Your comment" state={state} text={text} />
          <button disabled={isPending}>Save comment</button>
        </form>
      </details>
      <p role="status" className={styles.saved}>
        {state.done}
      </p>
    </>
  );
}
