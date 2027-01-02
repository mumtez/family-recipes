"use client";

import { useActionState, useEffect, useRef } from "react";
import form from "../../../../sign-in/sign-in.module.css";
import page from "../../../book-page.module.css";
import { CommentDate } from "./comment-date.tsx";
import styles from "./comments.module.css";
import { EditComment } from "./forms.tsx";
import type { RemoveAction, WriteAction } from "./writing.ts";

export type ShownComment = {
  id: number;
  authorName: string;
  text: string;
  createdAt: string;
  isEdited: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

type Props = { comments: ShownComment[]; change: WriteAction; remove: RemoveAction };

export function CommentList({ comments, change, remove: removeAction }: Props) {
  // One for the whole list, because the answer has to outlive the comment it is about.
  const [state, remove, isPending] = useActionState(removeAction, {});
  const answer = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone, and the keyboard would start again at the top of the page.
  useEffect(() => {
    if (state.done) answer.current?.focus();
  }, [state]);

  return (
    <>
      {comments.length === 0 && <p className={page.quiet}>No comments yet.</p>}
      <ol>
        {comments.map((comment) => (
          <li key={comment.id} className={styles.comment}>
            <p className={styles.byline}>
              <bdi className={styles.name}>{comment.authorName}</bdi>, <CommentDate at={comment.createdAt} />
              {comment.isEdited && ", edited"}
            </p>
            <p className={styles.text} dir="auto">
              {comment.text}
            </p>
            {comment.canDelete && (
              <div className={styles.choices}>
                {comment.canEdit && <EditComment change={change} id={comment.id} text={comment.text} />}
                {/* Opening this is the first step and the button inside the second, with or without scripts. */}
                <details name={`comment-${comment.id}`}>
                  <summary>Delete</summary>
                  <form action={remove} className={`${form.form} ${styles.form}`}>
                    <input type="hidden" name="commentId" value={comment.id} />
                    <p>Delete this comment for good?</p>
                    <button disabled={isPending}>Delete comment</button>
                  </form>
                </details>
              </div>
            )}
          </li>
        ))}
      </ol>
      {state.problem && (
        <p className={form.problem} role="alert">
          {state.problem}
        </p>
      )}
      <p ref={answer} role="status" tabIndex={-1} className={styles.answer}>
        {state.done}
      </p>
    </>
  );
}
