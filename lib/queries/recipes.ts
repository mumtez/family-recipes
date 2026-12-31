import type { Category } from "#lib/categories.ts";
import { query, transaction, type Query } from "#lib/db.ts";
import type { Filters } from "#lib/filters.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { addPerson, type NewPerson } from "#lib/queries/people.ts";

export type Recipe = {
  id: number;
  title: string;
  arabicTitle: string | null;
  personId: number;
  personName: string;
  category: Category | null;
  description: string | null;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: string[];
  steps: string[];
  notes: string | null;
  status: RecipeStatus;
  /** The account that typed it in, if any. */
  enteredBy: number | null;
};

export async function findRecipe(id: number, statuses: RecipeStatus[]): Promise<Recipe | undefined> {
  const [recipe] = await query<Recipe>(
    `SELECT recipes.id, title, arabic_title AS "arabicTitle",
            person_id AS "personId", people.name AS "personName", category, description,
            servings, prep_minutes AS "prepMinutes", cook_minutes AS "cookMinutes",
            ingredients, steps, notes, status, entered_by AS "enteredBy"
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

/** The text of a recipe as someone entered it, from a person already on the site or a new one. */
export type RecipeText = {
  title: string;
  arabicTitle: string | null;
  from: { personId: number } | { newPerson: NewPerson };
  category: Category | null;
  description: string | null;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: string[];
  steps: string[];
  notes: string | null;
  status: RecipeStatus;
};

/** Adds the person if they are new. Returns undefined if they are neither new nor on the site. */
async function personOf({ from }: RecipeText, query: Query): Promise<number | undefined> {
  if ("newPerson" in from) return addPerson(from.newPerson, query);
  // Locked, so that the person cannot be deleted before the recipe is saved.
  const [person] = await query<{ id: number }>("SELECT id FROM people WHERE id = $1 FOR KEY SHARE", [from.personId]);
  return person?.id;
}

const columns = `person_id, title, arabic_title, category, description, servings, prep_minutes, cook_minutes,
  ingredients, steps, notes, status`;

const valuesOf = (personId: number, recipe: RecipeText) => [
  personId,
  recipe.title,
  recipe.arabicTitle,
  recipe.category,
  recipe.description,
  recipe.servings,
  recipe.prepMinutes,
  recipe.cookMinutes,
  recipe.ingredients,
  recipe.steps,
  recipe.notes,
  recipe.status,
];

/** Adds a recipe, and its person if they are new: both or neither. */
export function addRecipe(recipe: RecipeText, enteredBy: number): Promise<number | "no such person"> {
  return transaction(async (query) => {
    const personId = await personOf(recipe, query);
    if (personId === undefined) return "no such person";
    const [added] = await query<{ id: number }>(
      `INSERT INTO recipes (${columns}, entered_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [...valuesOf(personId, recipe), enteredBy],
    );
    if (!added) throw new Error("The recipe was not added");
    return added.id;
  });
}

/** Changes a draft, and adds its person if they are new: both or neither. */
export function changeDraft(id: number, recipe: RecipeText): Promise<"changed" | "not a draft" | "no such person"> {
  return transaction(async (query) => {
    // Someone else may have published it since the caller looked.
    const drafts = await query("SELECT id FROM recipes WHERE id = $1 AND status = 'draft' FOR UPDATE", [id]);
    if (drafts.length === 0) return "not a draft";
    const personId = await personOf(recipe, query);
    if (personId === undefined) return "no such person";
    await query(
      `UPDATE recipes SET (${columns}) = ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) WHERE id = $13`,
      [...valuesOf(personId, recipe), id],
    );
    return "changed";
  });
}
