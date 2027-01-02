import { refresh, revalidatePath } from "next/cache";
import { RECIPES_PER_MEAL } from "#lib/meal-rules.ts";
import type { MealText } from "#lib/queries/meals.ts";
import { checkMeal, readTypedMeal, type MealProblems, type TypedMeal } from "#lib/validation/meal.ts";

export type MealFormState = {
  typed: TypedMeal;
  problems: MealProblems;
  /** Set when something other than a field is in the way. */
  message?: string;
};

export type MealAction = (previous: MealFormState, formData: FormData) => Promise<MealFormState>;

/** Before scripts load, the button that adds a line to the form sends it, and nothing is saved. */
export function withAnotherLine(formData: FormData): MealFormState | undefined {
  if (!formData.has("another")) return undefined;
  const typed = readTypedMeal(formData);
  if (typed.recipes.length >= RECIPES_PER_MEAL) return { typed, problems: {} };
  return { typed: { ...typed, recipes: [...typed.recipes, { recipe: "", chef: "" }] }, problems: {} };
}

const refusals = {
  "no such recipe": "Not saved: a recipe you chose is not in the book any more. Look at your choices again.",
  "no such account": "Not saved: someone you chose no longer has an account here. Look at your choices again.",
  slowed: "Not saved: that is a lot of meals at once. Wait an hour, then try again.",
};

/**
 * Checks the form and saves it with `save`, which returns the meal's number. Returns the form
 * with its problems if it cannot be saved. Ask the permissions module before calling it.
 */
export async function saveMeal(
  typed: TypedMeal,
  save: (meal: MealText) => Promise<number | keyof typeof refusals>,
): Promise<number | MealFormState> {
  const checked = checkMeal(typed);
  if ("problems" in checked) return { typed, problems: checked.problems };
  const saved = await save(checked.meal);
  if (typeof saved === "string") {
    // The choices on the page are older than what is missing from them now.
    refresh();
    return { typed, problems: {}, message: refusals[saved] };
  }
  revalidatePath("/", "layout");
  return saved;
}
