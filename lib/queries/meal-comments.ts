import { query } from "#lib/db.ts";
import type { Comment } from "#lib/queries/comments.ts";

/** Oldest first. */
export function listMealComments(mealId: number): Promise<Comment[]> {
  return query<Comment>(
    `SELECT meal_comments.id, account_id AS "authorId", display_name AS "authorName", text,
            created_at AS "createdAt", edited_at IS NOT NULL AS "isEdited"
       FROM meal_comments
       JOIN accounts ON accounts.id = account_id
      WHERE meal_id = $1
      ORDER BY meal_comments.id`,
    [mealId],
  );
}

/** False when there is no such meal. */
export async function addMealComment(mealId: number, authorId: number, text: string) {
  const added = await query(
    "INSERT INTO meal_comments (meal_id, account_id, text) SELECT id, $2, $3 FROM meals WHERE id = $1 RETURNING id",
    [mealId, authorId, text],
  );
  return added.length > 0;
}

export async function findMealCommentAuthor(id: number): Promise<number | undefined> {
  const [comment] = await query<{ authorId: number }>(
    `SELECT account_id AS "authorId" FROM meal_comments WHERE id = $1`,
    [id],
  );
  return comment?.authorId;
}

/** Saving the same words again is not an edit. False when the comment is gone. */
export async function editMealComment(id: number, text: string) {
  const edited = await query(
    `UPDATE meal_comments
        SET text = $2, edited_at = CASE WHEN text = $2 THEN edited_at ELSE now() END
      WHERE id = $1
      RETURNING id`,
    [id, text],
  );
  return edited.length > 0;
}

export async function deleteMealComment(id: number) {
  await query("DELETE FROM meal_comments WHERE id = $1", [id]);
}
