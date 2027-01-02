import { z } from "zod";
import { addressId } from "#lib/address-id.ts";
import { RECIPES_PER_MEAL } from "#lib/meal-rules.ts";
import type { MealText } from "#lib/queries/meals.ts";
import { rowId } from "#lib/validation/fields.ts";
import { orNull, short } from "#lib/validation/text.ts";

export const mealChoice = z.object({ mealId: rowId });

/** The form as someone filled it in. Each choice is the number of a row, or nothing. */
export type TypedMeal = {
  eatenOn: string;
  name: string;
  recipes: { recipe: string; chef: string }[];
  tagged: string[];
};

/** `recipes` has a place for each line of the form. */
export type MealProblems = { eatenOn?: string; name?: string; tagged?: string; recipes?: (string | undefined)[] };

/** The fields of a line are called `recipe-0` and `chef-0`, and a ticked name `tag-12`. */
export function readTypedMeal(formData: FormData): TypedMeal {
  const fields = Object.fromEntries(formData);
  const text = (name: string) => (typeof fields[name] === "string" ? fields[name] : "");
  // More than a meal can have, because one that comes back from the trash can be too many.
  const lines = Array.from({ length: 5 * RECIPES_PER_MEAL }, (_, line) => line).filter((line) => `recipe-${line}` in fields);
  return {
    eatenOn: text("eatenOn"),
    name: text("name"),
    recipes: lines.map((line) => ({ recipe: text(`recipe-${line}`), chef: text(`chef-${line}`) })),
    tagged: Object.keys(fields).flatMap((name) => (name.startsWith("tag-") ? name.slice(4) : [])),
  };
}

/** The latest day that it is anywhere, because the server does not know where someone is. */
const today = () => new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);

const fields = z.object({
  eatenOn: z
    .string()
    .pipe(z.iso.date("Choose the day of the meal."))
    .refine((day) => day >= "1900-01-01", "Choose a day in 1900 or later.")
    .refine((day) => day <= today(), "Choose a day that is not in the future."),
  name: short(100).transform(orNull),
});

// Only a form that did not come from the page has these.
const unknownRecipe = "Choose a recipe from the list.";
const unknownAccount = "Choose someone from the list.";

export function checkMeal(typed: TypedMeal): { meal: MealText } | { problems: MealProblems } {
  const problems: MealProblems = {};
  const form = fields.safeParse(typed);
  for (const { path, message } of form.error?.issues ?? []) problems[path[0] as "eatenOn" | "name"] ??= message;

  const recipes: MealText["recipes"] = [];
  const lines = typed.recipes.map(({ recipe, chef }) => {
    if (recipe === "") return chef === "" ? undefined : "Choose the recipe they cooked too.";
    const [recipeId, chefId] = [addressId(recipe), chef === "" ? null : addressId(chef)];
    if (recipeId === undefined) return unknownRecipe;
    if (chefId === undefined) return unknownAccount;
    if (recipes.some((other) => other.recipeId === recipeId)) return "This recipe is here twice. Choose another one.";
    if (recipes.length === RECIPES_PER_MEAL) return `A meal can have ${RECIPES_PER_MEAL} recipes. Choose “None” for the others.`;
    recipes.push({ recipeId, chefId });
    return undefined;
  });
  if (lines.some((problem) => problem !== undefined)) problems.recipes = lines;

  const tagged = typed.tagged.flatMap((id) => addressId(id) ?? []);
  if (tagged.length < typed.tagged.length) problems.tagged = unknownAccount;

  if (!form.success || Object.keys(problems).length > 0) return { problems };
  return { meal: { ...form.data, recipes, tagged } };
}
