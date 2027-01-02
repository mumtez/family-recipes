import Link from "next/link";
import { canComment, canOpenSecondStep } from "#lib/permissions.ts";
import { listComments } from "#lib/queries/comments.ts";
import { currentViewer } from "#lib/session.ts";
import page from "../../../book-page.module.css";
import { changeComment, removeComment, writeComment } from "./actions.ts";
import { CommentSection } from "./comment-section.tsx";
import styles from "./comments.module.css";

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
            <Link href="/second-step" className={styles.signIn}>Finish sign-in setup</Link>
          ) : (
            <Link href="/sign-in" className={styles.signIn}>Sign in</Link>
          )}{" "}
          to read and write comments.
        </p>
      </section>
    );
  }

  return (
    <CommentSection
      viewer={viewer}
      comments={await listComments(recipeId)}
      about={{ name: "recipeId", value: recipeId }}
      write={writeComment}
      change={changeComment}
      remove={removeComment}
    />
  );
}
