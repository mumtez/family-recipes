import { transaction, type Query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { DAYS_IN_TRASH } from "#lib/trash-rules.ts";

/**
 * Runs statements that also see deleted recipes. The database hides those from every other
 * query: see db/migrations/090_trash.sql.
 */
export function withTrash<Result>(work: (query: Query) => Promise<Result>): Promise<Result> {
  return transaction(async (query) => {
    await query("SELECT set_config('recipes.with_trash', 'on', true)");
    return work(query);
  });
}

/** Puts a recipe in the trash. False when it is not there, or already deleted. */
export function deleteRecipe(id: number, deletedBy: number): Promise<boolean> {
  return withTrash(async (query) => {
    const deleted = await query(
      "UPDATE recipes SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id",
      [id, deletedBy],
    );
    return deleted.length > 0;
  });
}

// Someone who deletes by mistake has this long to ask the admin for it back.
const isKept = `deleted_at > now() - interval '${DAYS_IN_TRASH} days'`;

export type DeletedRecipe = {
  id: number;
  title: string;
  status: RecipeStatus;
  personName: string;
  deletedBy: string;
  deletedAt: Date;
  daysLeft: number;
};

/** Latest first. */
export function listTrash(): Promise<DeletedRecipe[]> {
  return withTrash((query) =>
    query<DeletedRecipe>(
      `SELECT recipes.id, title, status, people.name AS "personName",
              accounts.display_name AS "deletedBy", deleted_at AS "deletedAt",
              ceil(${DAYS_IN_TRASH} - extract(epoch FROM now() - deleted_at) / 86400)::integer AS "daysLeft"
         FROM recipes
         JOIN people ON people.id = recipes.person_id
         JOIN accounts ON accounts.id = recipes.deleted_by
        WHERE ${isKept}
        ORDER BY deleted_at DESC, recipes.id DESC`,
    ),
  );
}

/** Brings back a recipe, which nothing changed while it was deleted. Undefined when it is not in the trash. */
export async function restoreRecipe(id: number): Promise<{ id: number; title: string } | undefined> {
  const [restored] = await withTrash((query) =>
    query<{ id: number; title: string }>(
      `UPDATE recipes SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND ${isKept} RETURNING id, title`,
      [id],
    ),
  );
  return restored;
}

/**
 * Removes the recipes whose time in the trash is over, with all that belongs to them, and
 * returns their ids. When two of these run at once, each recipe is in the answer of only one.
 */
export async function removeExpiredRecipes(): Promise<number[]> {
  const removed = await withTrash((query) =>
    query<{ id: number }>(`DELETE FROM recipes WHERE deleted_at IS NOT NULL AND NOT (${isKept}) RETURNING id`),
  );
  return removed.map(({ id }) => id);
}
