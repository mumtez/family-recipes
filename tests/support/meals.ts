import { randomBytes } from "node:crypto";
import { createAccount } from "./accounts.ts";
import { db, insert } from "./data.ts";

type MealValues = {
  account_id?: number;
  eaten_on?: string;
  name?: string | null;
  recipes?: { id: number; chef?: { id: number } }[];
  tagged?: { id: number }[];
};

/** A meal from a new member, unless told otherwise. */
export async function createMeal({ recipes = [], tagged = [], ...values }: MealValues = {}) {
  const account_id = values.account_id ?? (await createAccount()).id;
  const meal = await insert("meals", { eaten_on: "2020-02-29", ...values, account_id });
  for (const [index, { id, chef }] of recipes.entries()) {
    await db.query("INSERT INTO meal_recipes (meal_id, recipe_id, position, chef_id) VALUES ($1, $2, $3, $4)", [
      meal.id,
      id,
      index + 1,
      chef?.id ?? null,
    ]);
  }
  for (const { id } of tagged) await db.query("INSERT INTO meal_tags (meal_id, account_id) VALUES ($1, $2)", [meal.id, id]);
  return meal;
}

/** A row without files, for tests that only need to know it is there. */
export const createMealPhoto = (meal: { id: number }) =>
  insert("meal_photos", { meal_id: meal.id, file_name: randomBytes(16).toString("hex"), width: 60, height: 80, bytes: 1 });

/** As `fileNameOf` does for the other photos. */
export async function mealFileNameOf(photoId: number | undefined): Promise<string> {
  const { rows } = await db.query<{ file_name: string }>("SELECT file_name FROM meal_photos WHERE id = $1", [photoId]);
  return rows[0]?.file_name ?? "no such photo";
}
