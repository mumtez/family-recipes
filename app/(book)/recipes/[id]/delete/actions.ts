"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canDeleteRecipe, visibleRecipeStatuses } from "#lib/permissions.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { deleteRecipe } from "#lib/queries/trash.ts";
import { currentViewer } from "#lib/session.ts";
import { trashForm } from "#lib/validation/trash.ts";

export async function removeRecipe(_previous: null, formData: FormData): Promise<null> {
  const viewer = await currentViewer();
  // The form is only on pages of people who may, so the session has probably ended since.
  if (!viewer) redirect("/sign-in");

  const { recipeId } = trashForm.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const recipe = await findRecipe(recipeId, visibleRecipeStatuses(viewer));
  if (!recipe || !canDeleteRecipe(viewer, recipe)) notFound();

  if (!(await deleteRecipe(recipeId, viewer.id))) notFound();
  revalidatePath("/", "layout");
  redirect("/");
}
