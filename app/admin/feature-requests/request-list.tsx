"use client";

import { useActionState, useEffect, useRef } from "react";
import { CommentDate } from "../../(book)/recipes/[id]/comments/comment-date.tsx";
import comments from "../../(book)/recipes/[id]/comments/comments.module.css";
import form from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { markRequest, removeRequest } from "./actions.ts";

export type ShownRequest = { id: number; authorName: string; text: string; createdAt: string; isDone: boolean };

export function RequestList({ requests }: { requests: ShownRequest[] }) {
  // One of each for the whole list, because an answer has to outlive the request it is about.
  const [marked, mark, isMarking] = useActionState(markRequest, {});
  const [removed, remove, isRemoving] = useActionState(removeRequest, {});
  const answer = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone, and the keyboard would start again at the top of the page.
  useEffect(() => {
    if (removed.done) answer.current?.focus();
  }, [removed]);

  return (
    <div className={comments.comments}>
      {marked.problem && (
        <p className={form.problem} role="alert">
          {marked.problem}
        </p>
      )}
      <p role="status">{marked.done}</p>
      <p ref={answer} role="status" tabIndex={-1} className={comments.answer}>
        {removed.done}
      </p>
      {requests.length === 0 && <p>Nobody has asked for anything yet.</p>}
      <ol>
        {requests.map((request) => (
          <li key={request.id} className={comments.comment}>
            <p className={comments.byline}>
              <bdi className={comments.name}>{request.authorName}</bdi>, <CommentDate at={request.createdAt} />
              {request.isDone && ", done"}
            </p>
            <p className={comments.text} dir="auto">
              {request.text}
            </p>
            <form action={mark} className={`${form.form} ${comments.form}`}>
              <input type="hidden" name="requestId" value={request.id} />
              <input type="hidden" name="isDone" value={request.isDone ? "no" : "yes"} />
              <button disabled={isMarking} className={styles.quiet}>
                {request.isDone ? "Open again" : "Mark as done"}
              </button>
            </form>
            <div className={comments.choices}>
              {/* Opening this is the first step and the button inside the second, with or without scripts. */}
              <details>
                <summary>Delete</summary>
                <form action={remove} className={`${form.form} ${comments.form}`}>
                  <input type="hidden" name="requestId" value={request.id} />
                  <p>Delete this request for good?</p>
                  <button disabled={isRemoving}>Delete request</button>
                </form>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
