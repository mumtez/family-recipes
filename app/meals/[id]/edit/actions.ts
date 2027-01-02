"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canChangeMeal, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeMeal, deleteMeal, findMeal } from "#lib/queries/meals.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { mealChoice, readTypedMeal } from "#lib/validation/meal.ts";
import { signedOut } from "../../../(book)/recipes/save-recipe.ts";
import { saveMeal, withAnotherLine, type MealFormState } from "../../save-meal.ts";

export type DeleteState = { message?: string };

/** The meal a form is about, and who sent it. Undefined for a visitor. */
async function openMeal(formData: FormData) {
  const viewer = await currentViewer();
  if (!viewer) return undefined;
  const { mealId } = mealChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const meal = await findMeal(mealId);
  if (!meal || !canChangeMeal(viewer, meal)) notFound();
  return { viewer, mealId };
}

export async function editMeal(_previous: MealFormState, formData: FormData): Promise<MealFormState> {
  const opened = await openMeal(formData);
  const typed = readTypedMeal(formData);
  if (!opened) return { typed, problems: {}, message: signedOut };
  const longer = withAnotherLine(formData);
  if (longer) return longer;

  const { viewer, mealId } = opened;
  const result = await saveMeal(typed, async (meal) => {
    const changed = await changeMeal(mealId, meal, visibleRecipeStatuses(viewer));
    if (changed === "gone") notFound();
    return changed === "changed" ? mealId : changed;
  });
  if (typeof result !== "number") return result;
  redirect(`/meals/${mealId}`);
}

export async function removeMeal(_previous: DeleteState, formData: FormData): Promise<DeleteState> {
  const opened = await openMeal(formData);
  if (!opened) return { message: "Not deleted: you are signed out. Sign in and try again." };

  await deleteMeal(opened.mealId);
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  redirect("/meals");
}
