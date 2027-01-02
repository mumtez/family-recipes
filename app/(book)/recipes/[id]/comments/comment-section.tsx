import { canDeleteComment, canEditComment, type Viewer } from "#lib/permissions.ts";
import type { Comment } from "#lib/queries/comments.ts";
import { CommentList } from "./comment-list.tsx";
import styles from "./comments.module.css";
import { NewComment } from "./forms.tsx";
import type { RemoveAction, WriteAction } from "./writing.ts";

type Props = {
  viewer: Viewer;
  comments: Comment[];
  about: { name: "recipeId" | "mealId"; value: number };
  write: WriteAction;
  change: WriteAction;
  remove: RemoveAction;
};

/** The comments on a recipe or a meal, for someone who may read them. */
export function CommentSection({ viewer, comments, about, write, change, remove }: Props) {
  return (
    <section aria-labelledby="comments" className={styles.comments}>
      <h2 id="comments">Comments</h2>
      <CommentList
        comments={comments.map(({ authorId, createdAt, ...comment }) => ({
          ...comment,
          createdAt: createdAt.toISOString(),
          canEdit: canEditComment(viewer, authorId),
          canDelete: canDeleteComment(viewer, authorId),
        }))}
        change={change}
        remove={remove}
      />
      <NewComment write={write} about={about} />
    </section>
  );
}
