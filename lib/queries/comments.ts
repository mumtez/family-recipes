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
