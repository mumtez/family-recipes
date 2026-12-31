import { canDeleteRecipe } from "#lib/permissions.ts";
import type { Recipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { DeleteForm } from "./delete-form.tsx";

/** The way to delete a recipe, for those who may. */
export async function DeleteRecipe({ recipe }: { recipe: Recipe }) {
  return canDeleteRecipe(await currentViewer(), recipe) ? <DeleteForm recipeId={recipe.id} /> : null;
}
