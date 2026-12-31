import Link from "next/link";
import { canComment, canOpenSecondStep } from "#lib/permissions.ts";
import { listComments } from "#lib/queries/comments.ts";
import { currentViewer } from "#lib/session.ts";
import page from "../../../book-page.module.css";
import styles from "./comments.module.css";
import { CommentDate } from "./comment-date.tsx";
import { NewComment } from "./forms.tsx";

/** The end of a recipe page. Comments are not even looked up for someone who may not read them. */
export async function Comments({ recipeId }: { recipeId: number }) {
  const viewer = await currentViewer();
  if (!canComment(viewer)) {
    return (
      <section aria-labelledby="comments">
        <h2 id="comments">Comments</h2>
        <p className={page.quiet}>
          {/* The sign-in page turns away an admin who only owes the second step. */}
          {canOpenSecondStep(viewer) ? (
            <Link href="/second-step">Set up the second step</Link>
          ) : (
            <Link href="/sign-in">Sign in</Link>
          )}{" "}
          to read and write comments.
        </p>
      </section>
    );
  }

  const comments = await listComments(recipeId);
  return (
    <section aria-labelledby="comments" className={styles.comments}>
      <h2 id="comments">Comments</h2>
      {comments.length === 0 && <p className={page.quiet}>No comments yet.</p>}
      <ol>
        {comments.map((comment) => (
          <li key={comment.id} className={styles.comment}>
            <p className={styles.byline}>
              <bdi className={styles.name}>{comment.authorName}</bdi>,{" "}
              <CommentDate at={comment.createdAt.toISOString()} />
            </p>
            <p className={styles.text} dir="auto">
              {comment.text}
            </p>
          </li>
        ))}
      </ol>
      <NewComment recipeId={recipeId} />
    </section>
  );
}
