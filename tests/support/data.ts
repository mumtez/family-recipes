// Sets up rows directly, as the database owner. All tests share one database,
// so give each test its own rows and never empty a table.
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

export const db = new Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  allowExitOnIdle: true,
});

/** A name no other test uses. */
export const unique = (name: string) => `${name} ${randomUUID().slice(0, 8)}`;

export async function insert<Row extends object>(table: string, row: Row): Promise<Row & { id: number }> {
  const columns = Object.keys(row);
  const places = columns.map((_, index) => `$${index + 1}`);
  const { rows } = await db.query(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${places.join(", ")}) RETURNING id`,
    Object.values(row),
  );
  return { ...row, id: rows[0].id };
}

type PersonValues = {
  name?: string;
  arabic_name?: string | null;
  relation?: string | null;
  story?: string | null;
};

export function createPerson(values: PersonValues = {}) {
  return insert("people", { name: unique("Test person"), ...values });
}

type RecipeValues = {
  person_id?: number;
  title?: string;
  arabic_title?: string | null;
  description?: string | null;
  category?: string | null;
  servings?: number | null;
  prep_minutes?: number | null;
  cook_minutes?: number | null;
  ingredients?: string[];
  steps?: string[];
  notes?: string | null;
  links?: string[];
  status?: "draft" | "published";
  entered_by?: number;
};

/** A published recipe from a new person, unless told otherwise. */
export async function createRecipe(values: RecipeValues = {}) {
  return insert("recipes", {
    person_id: values.person_id ?? (await createPerson()).id,
    title: unique("Test recipe"),
    ingredients: ["1 cup test rice"],
    steps: ["Cook the test rice."],
    status: "published",
    ...values,
  });
}

/** Deletes a recipe as the site does, now or some days ago, without a page to do it from. */
export async function putInTrash(recipe: { id: number }, deletedBy: { id: number }, daysAgo = 0) {
  await db.query(
    "UPDATE recipes SET deleted_at = now() - make_interval(days => $3), deleted_by = $2 WHERE id = $1",
    [recipe.id, deletedBy.id, daysAgo],
  );
}

/** Gives a recipe a version before the one it has now, with this title. */
export async function addEarlierVersion(recipe: { id: number }, title = unique("Earlier title")) {
  await db.query(
    `INSERT INTO recipe_versions (recipe_id, version, changed_at, person_name, person_id, title, ingredients, steps, status)
     SELECT recipes.id, version, changed_at, people.name, person_id, $2, ingredients, steps, status
       FROM recipes JOIN people ON people.id = person_id WHERE recipes.id = $1`,
    [recipe.id, title],
  );
  await db.query("UPDATE recipes SET version = version + 1 WHERE id = $1", [recipe.id]);
}
