import { transaction, type Query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { columns, holdPerson, valuesOf, type RecipeText } from "#lib/queries/recipes.ts";
import { addPerson } from "#lib/queries/people.ts";

/** The newest version, for someone whose copy is older. */
export type NewerVersion = {
  version: number;
  status: RecipeStatus;
  changedAt: Date;
  /** Null when no account made the change. */
  changedById: number | null;
  changedByName: string | null;
};

/** The recipe as it is now. No one else can change it before the end of the transaction. */
async function lockRecipe(query: Query, id: number): Promise<NewerVersion | undefined> {
  // On its own: a join in the same statement would still show accounts from before it waited.
  await query("SELECT id FROM recipes WHERE id = $1 FOR UPDATE", [id]);
  const [recipe] = await query<NewerVersion>(
    `SELECT version, status, changed_at AS "changedAt", changed_by AS "changedById", display_name AS "changedByName"
       FROM recipes
       LEFT JOIN accounts ON accounts.id = changed_by
      WHERE recipes.id = $1`,
    [id],
  );
  return recipe;
}

async function isSameAsNow(query: Query, id: number, values: unknown[]): Promise<boolean> {
  const same = await query(
    `SELECT id FROM recipes
      WHERE id = $13
        AND (${columns}) IS NOT DISTINCT FROM ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [...values, id],
  );
  return same.length > 0;
}

/** Keeps the recipe as it is as an earlier version, and puts the new text in its place. */
async function saveNextVersion(query: Query, id: number, values: unknown[], changedBy: number) {
  await query(
    `INSERT INTO recipe_versions (recipe_id, version, changed_at, changed_by, person_name, ${columns})
     SELECT recipes.id, version, changed_at, changed_by, people.name, ${columns}
       FROM recipes
       JOIN people ON people.id = recipes.person_id
      WHERE recipes.id = $1`,
    [id],
  );
  // The clock and not now(), which is when this began to wait for another change to finish.
  await query(
    `UPDATE recipes
        SET (${columns}) = ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12),
            version = version + 1, changed_at = clock_timestamp(), changed_by = $14
      WHERE id = $13`,
    [...values, id, changedBy],
  );
}

/**
 * Changes a recipe, keeping what it was, and adds its person if they are new: all or nothing.
 * `startedFrom` is the version that was on the screen. If the recipe has moved on since,
 * nothing changes and the newer version is returned. The same text again is not a change.
 */
export function changeRecipe(
  id: number,
  startedFrom: number,
  recipe: RecipeText,
  changedBy: number,
): Promise<"changed" | "gone" | "no such person" | NewerVersion> {
  return transaction(async (query) => {
    const now = await lockRecipe(query, id);
    if (!now) return "gone";

    const { from } = recipe;
    if ("newPerson" in from) {
      if (now.version !== startedFrom) return now;
      await saveNextVersion(query, id, valuesOf(await addPerson(from.newPerson, query), recipe), changedBy);
      return "changed";
    }
    const values = valuesOf(from.personId, recipe);
    // First, so that pressing the button twice is not a conflict with oneself.
    if (await isSameAsNow(query, id, values)) return "changed";
    if (now.version !== startedFrom) return now;
    if (!(await holdPerson(query, from.personId))) return "no such person";
    await saveNextVersion(query, id, values, changedBy);
    return "changed";
  });
}
