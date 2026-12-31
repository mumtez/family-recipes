"use server";

import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { canEditRecipe, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeRecipe, findRecipe, type RecipeText } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { readTyped, saveRecipe, signedOut, type RecipeFormState } from "../../save-recipe.ts";

export async function editRecipe(_previous: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { typed, problems: {}, message: signedOut };

  const id = addressId(String(formData.get("recipeId"))) ?? notFound();
  const recipe = await findRecipe(id, visibleRecipeStatuses(viewer));
  if (!recipe || !canEditRecipe(viewer, recipe)) notFound();

  const save = async (text: RecipeText) => {
    const result = await changeRecipe(id, text);
    if (result === "gone") notFound();
    return result === "changed" ? id : result;
  };
  return saveRecipe(typed, formData, save, recipe.status);
}
