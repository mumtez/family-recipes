import { transaction, type Query } from "#lib/db.ts";

/**
 * Runs statements that also see deleted recipes. The database hides those from every other
 * query: see db/migrations/090_trash.sql.
 */
function withTrash<Result>(work: (query: Query) => Promise<Result>): Promise<Result> {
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
