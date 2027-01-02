import { query, transaction, type Query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { addPerson } from "#lib/queries/people.ts";
import { columns, holdPerson, valuesOf, type Recipe, type RecipeText } from "#lib/queries/recipes.ts";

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
async function lockRecipe(query: Query, id: number): Promise<(NewerVersion & { personId: number }) | undefined> {
  // On its own: a join in the same statement would still show accounts from before it waited.
  await query("SELECT id FROM recipes WHERE id = $1 FOR UPDATE", [id]);
  const [recipe] = await query<NewerVersion & { personId: number }>(
    `SELECT version, status, person_id AS "personId", changed_at AS "changedAt", changed_by AS "changedById", display_name AS "changedByName"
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
      WHERE id = $14
        AND (${columns}) IS NOT DISTINCT FROM ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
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
        SET (${columns}) = ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13),
            version = version + 1, changed_at = clock_timestamp(), changed_by = $15
      WHERE id = $14`,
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

/** The parts of a recipe's text, in the order of its page. */
export const recipeParts = [
  "title",
  "arabicTitle",
  "person",
  "category",
  "description",
  "links",
  "servings",
  "prepMinutes",
  "cookMinutes",
  "ingredients",
  "steps",
  "notes",
] as const;
export type RecipePart = (typeof recipeParts)[number];

// The database hides deleted recipes, but not what belongs to them.
const isNotInTrash = "EXISTS (SELECT FROM recipes WHERE recipes.id = recipe_id)";

/** One line in the list of a recipe's versions. `changed` is what became different from the one before. */
export type VersionSummary = {
  version: number;
  status: RecipeStatus;
  statusBefore: RecipeStatus | null;
  changedAt: Date;
  changedByName: string | null;
  changed: RecipePart[];
};

const isChanged = (part: RecipePart, condition: string) => `CASE WHEN ${condition} THEN '${part}' END`;
const isOther = (part: RecipePart, column: string) => isChanged(part, `${column} IS DISTINCT FROM lag(${column}) OVER earlier`);

/** Every version, the newest first. */
export function listVersions(recipeId: number): Promise<VersionSummary[]> {
  return query<VersionSummary>(
    `SELECT version, status, lag(status) OVER earlier AS "statusBefore", changed_at AS "changedAt",
            accounts.display_name AS "changedByName",
            CASE WHEN lag(version) OVER earlier IS NULL THEN '{}' ELSE array_remove(ARRAY[
              ${[
                isOther("title", "title"),
                isOther("arabicTitle", "arabic_title"),
                // A new name for the same person is no change. Two deleted people have only their names.
                isChanged(
                  "person",
                  `person_id IS DISTINCT FROM lag(person_id) OVER earlier
                   OR (person_id IS NULL AND person_name <> lag(person_name) OVER earlier)`,
                ),
                isOther("category", "category"),
                isOther("description", "description"),
                isOther("links", "links"),
                isOther("servings", "servings"),
                isOther("prepMinutes", "prep_minutes"),
                isOther("cookMinutes", "cook_minutes"),
                isOther("ingredients", "ingredients"),
                isOther("steps", "steps"),
                isOther("notes", "notes"),
              ].join(", ")}
            ], NULL) END AS changed
       FROM (
         SELECT version, changed_at, changed_by, person_name, ${columns} FROM recipe_versions
          WHERE recipe_id = $1 AND ${isNotInTrash}
         UNION ALL
         SELECT version, changed_at, changed_by, people.name, ${columns}
           FROM recipes JOIN people ON people.id = recipes.person_id
          WHERE recipes.id = $1
       ) AS versions
       LEFT JOIN accounts ON accounts.id = changed_by
     WINDOW earlier AS (ORDER BY version)
      ORDER BY version DESC`,
    [recipeId],
  );
}

/** An earlier version. `personId` is null when its person is no longer on the site. */
export type RecipeVersion = Omit<Recipe, "id" | "personId" | "enteredBy"> & {
  personId: number | null;
  changedAt: Date;
  changedByName: string | null;
};

/** Not for the newest version, which is the recipe itself. */
export async function findEarlierVersion(
  recipeId: number,
  version: number,
  run: Query = query,
): Promise<RecipeVersion | undefined> {
  const [found] = await run<RecipeVersion>(
    `SELECT version, title, arabic_title AS "arabicTitle", person_id AS "personId",
            coalesce(people.name, person_name) AS "personName", category, description, links, servings,
            prep_minutes AS "prepMinutes", cook_minutes AS "cookMinutes", ingredients, steps, notes, status,
            changed_at AS "changedAt", display_name AS "changedByName"
       FROM recipe_versions
       LEFT JOIN people ON people.id = person_id
       LEFT JOIN accounts ON accounts.id = changed_by
      WHERE recipe_id = $1 AND version = $2 AND ${isNotInTrash}`,
    [recipeId, version],
  );
  return found;
}

/**
 * What a recipe becomes when a version is restored. Its text returns, but nothing is
 * published by it, and an unfinished text makes the recipe a draft. When the person of that time
 * is gone, the recipe stays with the one it has now.
 */
export function afterRestoring(
  version: RecipeVersion,
  now: { personId: number; status: RecipeStatus },
): { personId: number; status: RecipeStatus } {
  const isFinished = version.ingredients.length > 0 && version.steps.length > 0;
  return { personId: version.personId ?? now.personId, status: isFinished ? now.status : "draft" };
}

/** Puts an earlier version in place of the newest, which is kept. `startedFrom` is as for `changeRecipe`. */
export function restoreVersion(
  recipeId: number,
  version: number,
  startedFrom: number,
  changedBy: number,
): Promise<"changed" | "gone" | NewerVersion> {
  return transaction(async (query) => {
    const now = await lockRecipe(query, recipeId);
    const earlier = await findEarlierVersion(recipeId, version, query);
    if (!now || !earlier) return "gone";
    if (now.version !== startedFrom) return now;

    // They may have been deleted a moment ago.
    if (earlier.personId !== null && !(await holdPerson(query, earlier.personId))) earlier.personId = null;
    const { personId, status } = afterRestoring(earlier, now);
    const values = valuesOf(personId, { ...earlier, status });
    if (!(await isSameAsNow(query, recipeId, values))) await saveNextVersion(query, recipeId, values, changedBy);
    return "changed";
  });
}
