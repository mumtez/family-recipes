import type { Category } from "#lib/categories.ts";
import { query, type Query } from "#lib/db.ts";
import type { Filters } from "#lib/filters.ts";
import type { RecipeStatus } from "#lib/permissions.ts";

export type Recipe = {
  id: number;
  title: string;
  arabicTitle: string | null;
  personId: number;
  personName: string;
  description: string | null;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: string[];
  steps: string[];
  notes: string | null;
  status: RecipeStatus;
};

export async function findRecipe(id: number, statuses: RecipeStatus[]): Promise<Recipe | undefined> {
  const [recipe] = await query<Recipe>(
    `SELECT recipes.id, title, arabic_title AS "arabicTitle",
            person_id AS "personId", people.name AS "personName", description,
            servings, prep_minutes AS "prepMinutes", cook_minutes AS "cookMinutes",
            ingredients, steps, notes, status
       FROM recipes
       JOIN people ON people.id = recipes.person_id
      WHERE recipes.id = $1 AND status = ANY ($2)`,
    [id, statuses],
  );
  return recipe;
}

/**
 * Whether there is such a recipe. Inside a transaction, it cannot be deleted before the end:
 * use it before adding something that belongs to the recipe.
 */
export async function holdRecipe(query: Query, id: number, statuses: RecipeStatus[]): Promise<boolean> {
  const found = await query("SELECT id FROM recipes WHERE id = $1 AND status = ANY ($2) FOR KEY SHARE", [id, statuses]);
  return found.length > 0;
}

/** What a line in a list of recipes shows. */
export type RecipeSummary = {
  id: number;
  title: string;
  arabicTitle: string | null;
  personName: string;
  category: Category | null;
  description: string | null;
  status: RecipeStatus;
};

const summaries = `
  SELECT recipes.id, title, arabic_title AS "arabicTitle", people.name AS "personName",
         category, description, status
    FROM recipes
    JOIN people ON people.id = recipes.person_id`;

/**
 * Every word searched for must be somewhere in the title, Arabic title, person or ingredients.
 * With `favoritesOf`, only that account's favorites are listed. `filters.favorites` alone does
 * nothing here, because it does not say whose.
 */
export function listRecipes(
  statuses: RecipeStatus[],
  filters: Omit<Filters, "favorites"> = {},
  favoritesOf?: number,
): Promise<RecipeSummary[]> {
  // strpos compares plain text, so % and _ mean only themselves.
  return query<RecipeSummary>(
    `${summaries}
      WHERE status = ANY ($1)
        AND ($2::integer IS NULL OR person_id = $2)
        AND ($3::text IS NULL OR category = $3)
        AND NOT EXISTS (
          SELECT FROM regexp_split_to_table(search_form($4), '\\s+') AS word
           WHERE strpos(recipes.search_text || E'\\n' || people.search_text, word) = 0
        )
        AND ($5::integer IS NULL OR EXISTS (
          SELECT FROM favorites WHERE recipe_id = recipes.id AND account_id = $5
        ))
      ORDER BY lower(title), lower(people.name), recipes.id`,
    [statuses, filters.person, filters.category, filters.q ?? "", favoritesOf],
  );
}

export function listRecipesFrom(personId: number, statuses: RecipeStatus[]): Promise<RecipeSummary[]> {
  return query<RecipeSummary>(
    `${summaries}
      WHERE person_id = $1 AND status = ANY ($2)
      ORDER BY lower(title), recipes.id`,
    [personId, statuses],
  );
}

export async function findNewestRecipe(statuses: RecipeStatus[]): Promise<RecipeSummary | undefined> {
  const [recipe] = await query<RecipeSummary>(
    `${summaries} WHERE status = ANY ($1) ORDER BY recipes.id DESC LIMIT 1`,
    [statuses],
  );
  return recipe;
}
