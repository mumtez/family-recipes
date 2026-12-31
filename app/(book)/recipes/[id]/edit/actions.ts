"use server";

import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { canFinishDraft, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeDraft, findRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { readTyped, saveRecipe, signedOut, type RecipeFormState } from "../../save-recipe.ts";

export async function finishDraft(_previous: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { typed, problems: {}, message: signedOut };

  const id = addressId(String(formData.get("recipeId"))) ?? notFound();
  const recipe = await findRecipe(id, visibleRecipeStatuses(viewer));
  if (!recipe || !canFinishDraft(viewer, recipe)) notFound();

  return saveRecipe(typed, formData, async (text) => {
    const result = await changeDraft(id, text);
    if (result === "not a draft") notFound();
    return result === "changed" ? id : result;
  });
}
