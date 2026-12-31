import { query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";

export type Comment = {
  id: number;
  authorId: number;
  authorName: string;
  text: string;
  createdAt: Date;
  isEdited: boolean;
};

/** Oldest first. */
export function listComments(recipeId: number): Promise<Comment[]> {
  return query<Comment>(
    `SELECT comments.id, account_id AS "authorId", display_name AS "authorName", text,
            created_at AS "createdAt", edited_at IS NOT NULL AS "isEdited"
       FROM comments
       JOIN accounts ON accounts.id = comments.account_id
      WHERE recipe_id = $1
      ORDER BY comments.id`,
    [recipeId],
  );
}

/** False when there is no such recipe among those the author may know about. */
export async function addComment(recipeId: number, statuses: RecipeStatus[], authorId: number, text: string) {
  const added = await query(
    `INSERT INTO comments (recipe_id, account_id, text)
     SELECT id, $3, $4 FROM recipes WHERE id = $1 AND status = ANY ($2)
     RETURNING id`,
    [recipeId, statuses, authorId, text],
  );
  return added.length > 0;
}

/** Undefined also when the recipe is deleted, so ask this before changing a comment. */
export async function findCommentAuthor(id: number): Promise<number | undefined> {
  const [comment] = await query<{ authorId: number }>(
    `SELECT account_id AS "authorId"
       FROM comments
       JOIN recipes ON recipes.id = comments.recipe_id
      WHERE comments.id = $1`,
    [id],
  );
  return comment?.authorId;
}

/** Saving the same words again is not an edit. False when the comment is gone. */
export async function editComment(id: number, text: string) {
  const edited = await query(
    `UPDATE comments
        SET text = $2, edited_at = CASE WHEN text = $2 THEN edited_at ELSE now() END
      WHERE id = $1
      RETURNING id`,
    [id, text],
  );
  return edited.length > 0;
}

export async function deleteComment(id: number) {
  await query("DELETE FROM comments WHERE id = $1", [id]);
}
