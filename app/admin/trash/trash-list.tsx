"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { CommentDate } from "../../(book)/recipes/[id]/comments/comment-date.tsx";
import form from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { restore } from "./actions.ts";
import trash from "./trash.module.css";

export type ShownRecipe = {
  id: number;
  title: string;
  personName: string;
  deletedBy: string;
  deletedAt: string;
  daysLeft: number;
};

export function TrashList({ recipes }: { recipes: ShownRecipe[] }) {
  // One for the whole list, because the answer has to outlive the line it is about.
  const [state, action, isPending] = useActionState(restore, {});
  const answer = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone, and the keyboard would start again at the top of the page.
  useEffect(() => {
    if (state.restored) answer.current?.focus();
  }, [state]);

  return (
    <>
      {state.problem && (
        <p className={form.problem} role="alert">
          {state.problem}
        </p>
      )}
      <p ref={answer} role="status" tabIndex={-1} className={trash.answer}>
        {state.restored && (
          <>
            <Link href={`/recipes/${state.restored.id}`}>
              <bdi>{state.restored.title}</bdi>
            </Link>{" "}
            is restored.
          </>
        )}
      </p>
      {recipes.length === 0 && <p>The trash is empty.</p>}
      <ul className={styles.accounts}>
        {recipes.map((recipe) => (
          <li key={recipe.id} className={trash.recipe}>
            <p dir="auto" className={styles.name}>
              {recipe.title}
            </p>
            <p className={styles.detail}>
              From <bdi>{recipe.personName}</bdi>
            </p>
            <p className={styles.detail}>
              Deleted by <bdi>{recipe.deletedBy}</bdi> on <CommentDate at={recipe.deletedAt} />
            </p>
            <p className={styles.detail}>{recipe.daysLeft === 1 ? "1 day left" : `${recipe.daysLeft} days left`}</p>
            <form action={action} className={form.form}>
              <input type="hidden" name="recipeId" value={recipe.id} />
              <button disabled={isPending} className={styles.quiet} aria-label={`Restore ${recipe.title}`}>
                Restore
              </button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
