"use server";

import { redirect } from "next/navigation";
import { canSeeMeals, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addMeal } from "#lib/queries/meals.ts";
import { takeAttempt } from "#lib/rate-limit.ts";
import { currentViewer } from "#lib/session.ts";
import { readTypedMeal } from "#lib/validation/meal.ts";
import { signedOut } from "../../(book)/recipes/save-recipe.ts";
import { saveMeal, withAnotherLine, type MealFormState } from "../save-meal.ts";

export async function postMeal(_previous: MealFormState, formData: FormData): Promise<MealFormState> {
  const viewer = await currentViewer();
  const typed = readTypedMeal(formData);
  if (!canSeeMeals(viewer)) return { typed, problems: {}, message: signedOut };
  const longer = withAnotherLine(formData);
  if (longer) return longer;

  const result = await saveMeal(typed, async (meal) => {
    if (!(await takeAttempt([{ key: `meals of ${viewer.id}`, attempts: 30, minutes: 60 }]))) return "slowed";
    return addMeal(meal, viewer.id, visibleRecipeStatuses(viewer));
  });
  if (typeof result !== "number") return result;
  redirect(`/meals/${result}/photos`);
}
