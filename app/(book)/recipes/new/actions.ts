"use server";

import { notFound } from "next/navigation";
import { canAddRecipes } from "#lib/permissions.ts";
import { addRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { readTyped, saveRecipe, signedOut, type RecipeFormState } from "../save-recipe.ts";

export async function addNewRecipe(_previous: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { typed, problems: {}, message: signedOut };
  if (!canAddRecipes(viewer)) notFound();
  return saveRecipe(typed, formData, (recipe) => addRecipe(recipe, viewer.id));
}
