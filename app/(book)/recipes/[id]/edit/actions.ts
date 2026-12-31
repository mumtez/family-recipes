"use server";

import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { canEditRecipe, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeRecipe } from "#lib/queries/recipe-versions.ts";
import { findRecipe, type RecipeText } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { readTyped, saveRecipe, signedOut, type RecipeFormState } from "../../save-recipe.ts";
import { asNewer } from "../newer.ts";

export async function editRecipe(previous: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { ...previous, typed, problems: {}, message: signedOut };

  const id = addressId(String(formData.get("recipeId"))) ?? notFound();
  const recipe = await findRecipe(id, visibleRecipeStatuses(viewer));
  if (!recipe || !canEditRecipe(viewer, recipe)) notFound();
  const version = addressId(String(formData.get("version"))) ?? notFound();

  const save = async (text: RecipeText) => {
    const result = await changeRecipe(id, version, text, viewer.id);
    if (result === "gone") notFound();
    if (typeof result === "object") return asNewer(result, viewer);
    return result === "changed" ? id : result;
  };
  const answer = await saveRecipe(typed, formData, save, recipe.status);
  // The page may be drawn again with the newest version, but what was typed still started from this one.
  const newer = answer.newer ?? previous.newer;
  return { ...answer, status: previous.status, newer, version: answer.newer?.version ?? version };
}
