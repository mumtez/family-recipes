import { query, transaction, type Query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import type { Photo } from "#lib/queries/photos.ts";

/** Someone with an account, without anything that only the admin may know. */
export type AccountName = { id: number; name: string };

export type Meal = {
  id: number;
  /** The day alone, as in 2027-01-31. */
  eatenOn: string;
  name: string | null;
  postedBy: number;
  postedByName: string;
};

const meals = `
  SELECT meals.id, to_char(eaten_on, 'YYYY-MM-DD') AS "eatenOn", name,
         account_id AS "postedBy", display_name AS "postedByName"
    FROM meals
    JOIN accounts ON accounts.id = meals.account_id`;

export async function findMeal(id: number): Promise<Meal | undefined> {
  const [meal] = await query<Meal>(`${meals} WHERE meals.id = $1`, [id]);
  return meal;
}

export type MealRecipe = {
  id: number;
  title: string;
  status: RecipeStatus;
  personName: string;
  chefId: number | null;
  chefName: string | null;
};

/** In the order they were entered. Those in the trash are left out. */
export function listMealRecipes(mealId: number, statuses: RecipeStatus[]): Promise<MealRecipe[]> {
  return query<MealRecipe>(
    `SELECT recipes.id, title, status, people.name AS "personName", chef_id AS "chefId", display_name AS "chefName"
       FROM meal_recipes
       JOIN recipes ON recipes.id = meal_recipes.recipe_id
       JOIN people ON people.id = person_id
       LEFT JOIN accounts ON accounts.id = chef_id
      WHERE meal_id = $1 AND status = ANY ($2)
      ORDER BY position, recipes.id`,
    [mealId, statuses],
  );
}

/** Who was there. */
export function listTagged(mealId: number): Promise<AccountName[]> {
  return query<AccountName>(
    `SELECT id, display_name AS name
       FROM meal_tags JOIN accounts ON accounts.id = account_id
      WHERE meal_id = $1
      ORDER BY lower(display_name), id`,
    [mealId],
  );
}

/** Who can be chosen: everyone who can sign in and, for a meal that is there, whoever is on it already. */
const canBeChosen = `(NOT disabled
  OR EXISTS (SELECT FROM meal_tags WHERE meal_id = $1 AND account_id = accounts.id)
  OR EXISTS (SELECT FROM meal_recipes WHERE meal_id = $1 AND chef_id = accounts.id))`;

export function listChoosable(mealId?: number): Promise<AccountName[]> {
  return query<AccountName>(
    `SELECT id, display_name AS name FROM accounts WHERE ${canBeChosen} ORDER BY lower(display_name), id`,
    [mealId ?? null],
  );
}

export type MealSummary = Meal & { photo: Photo | null; recipes: string[]; tagged: string[] };

/** Latest day first. Asks for one more than `count` to know whether there are others: `hasMore`. */
export async function listMeals(
  statuses: RecipeStatus[],
  { count, skip }: { count: number; skip: number },
): Promise<{ meals: MealSummary[]; hasMore: boolean }> {
  const found = await query<MealSummary>(
    `SELECT meal.*,
            (SELECT json_build_object('id', id, 'caption', NULL, 'width', width, 'height', height)
               FROM meal_photos WHERE meal_id = meal.id ORDER BY id LIMIT 1) AS photo,
            ARRAY(SELECT title FROM meal_recipes JOIN recipes ON recipes.id = recipe_id
                   WHERE meal_id = meal.id AND status = ANY ($1) ORDER BY position, recipes.id) AS recipes,
            ARRAY(SELECT display_name FROM meal_tags JOIN accounts ON accounts.id = account_id
                   WHERE meal_id = meal.id ORDER BY lower(display_name), accounts.id) AS tagged
       FROM (${meals} ORDER BY eaten_on DESC, meals.id DESC LIMIT $2 OFFSET $3) AS meal
      ORDER BY "eatenOn" DESC, id DESC`,
    [statuses, count + 1, skip],
  );
  return { meals: found.slice(0, count), hasMore: found.length > count };
}

/** What the form of a meal holds, once it is checked. */
export type MealText = {
  eatenOn: string;
  name: string | null;
  recipes: { recipeId: number; chefId: number | null }[];
  tagged: number[];
};

/** What was chosen and is not there any more, or never was. */
type Missing = "no such recipe" | "no such account";

/** Undone as a whole when something that was chosen is missing. */
class MissingChoice extends Error {
  readonly missing: Missing;
  constructor(missing: Missing) {
    super(missing);
    this.missing = missing;
  }
}

async function unlessMissing<Result>(work: (query: Query) => Promise<Result>): Promise<Result | Missing> {
  try {
    return await transaction(work);
  } catch (error) {
    if (error instanceof MissingChoice) return error.missing;
    throw error;
  }
}

/** Everyone the form names, held in the order that lib/queries/accounts.ts does, so that two changes cannot block each other. */
async function holdAccounts(query: Query, ids: number[]) {
  await query("SELECT id FROM accounts WHERE id = ANY ($1) ORDER BY id FOR KEY SHARE", [ids]);
}

const namedOn = ({ recipes, tagged }: MealText) => [
  ...new Set([...tagged, ...recipes.flatMap(({ chefId }) => chefId ?? [])]),
];

/** Puts the recipes and tags of the form on the meal, in place of those it has. Hold the accounts first. */
async function setChoices(query: Query, mealId: number, meal: MealText, statuses: RecipeStatus[]) {
  const { recipes, tagged } = meal;
  const people = namedOn(meal);
  const known = await query(`SELECT id FROM accounts WHERE ${canBeChosen} AND id = ANY ($2)`, [mealId, people]);
  if (known.length < people.length) throw new MissingChoice("no such account");

  const recipeIds = recipes.map(({ recipeId }) => recipeId);
  // Held until the end, so that none of them can go to the trash in between.
  const found = await query("SELECT id FROM recipes WHERE id = ANY ($1) AND status = ANY ($2) ORDER BY id FOR SHARE", [
    recipeIds,
    statuses,
  ]);
  if (found.length < recipeIds.length) throw new MissingChoice("no such recipe");

  // A recipe in the trash was not on the form. It stays, and is back on the meal once it is restored.
  await query("DELETE FROM meal_recipes WHERE meal_id = $1 AND recipe_id IN (SELECT id FROM recipes)", [mealId]);
  await query(
    `INSERT INTO meal_recipes (meal_id, recipe_id, chef_id, position)
     SELECT $1, recipe_id, chef_id, position
       FROM unnest($2::integer[], $3::integer[]) WITH ORDINALITY AS chosen (recipe_id, chef_id, position)`,
    [mealId, recipeIds, recipes.map(({ chefId }) => chefId)],
  );
  await query("DELETE FROM meal_tags WHERE meal_id = $1", [mealId]);
  await query("INSERT INTO meal_tags (meal_id, account_id) SELECT $1, unnest($2::integer[])", [mealId, tagged]);
}

/** Returns the new meal's number. */
export function addMeal(meal: MealText, postedBy: number, statuses: RecipeStatus[]): Promise<number | Missing> {
  return unlessMissing(async (query) => {
    await holdAccounts(query, [postedBy, ...namedOn(meal)]);
    const [added] = await query<{ id: number }>(
      "INSERT INTO meals (account_id, eaten_on, name) VALUES ($1, $2, $3) RETURNING id",
      [postedBy, meal.eatenOn, meal.name],
    );
    if (!added) throw new Error("The meal was not added");
    await setChoices(query, added.id, meal, statuses);
    return added.id;
  });
}

export function changeMeal(id: number, meal: MealText, statuses: RecipeStatus[]): Promise<"changed" | "gone" | Missing> {
  return unlessMissing(async (query) => {
    await holdAccounts(query, namedOn(meal));
    const changed = await query("UPDATE meals SET eaten_on = $2, name = $3 WHERE id = $1 RETURNING id", [
      id,
      meal.eatenOn,
      meal.name,
    ]);
    if (changed.length === 0) return "gone";
    await setChoices(query, id, meal, statuses);
    return "changed";
  });
}

/** For good, with its photos and comments. The files go with `removeLoosePhotoFiles`. */
export async function deleteMeal(id: number) {
  await query("DELETE FROM meals WHERE id = $1", [id]);
}
