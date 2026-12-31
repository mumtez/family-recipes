import { query, transaction } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { holdRecipe } from "#lib/queries/recipes.ts";

// The contents narrow to someone's favorites in listRecipes, in recipes.ts.

export async function isFavoriteOf(accountId: number, recipeId: number): Promise<boolean> {
  const found = await query("SELECT recipe_id FROM favorites WHERE account_id = $1 AND recipe_id = $2", [
    accountId,
    recipeId,
  ]);
  return found.length > 0;
}

export function changeFavorite(
  accountId: number,
  recipeId: number,
  isFavorite: boolean,
  statuses: RecipeStatus[],
): Promise<"changed" | "not found"> {
  return transaction(async (query) => {
    if (!(await holdRecipe(query, recipeId, statuses))) return "not found";
    await query(
      isFavorite
        ? "INSERT INTO favorites (account_id, recipe_id) VALUES ($1, $2) ON CONFLICT DO NOTHING"
        : "DELETE FROM favorites WHERE account_id = $1 AND recipe_id = $2",
      [accountId, recipeId],
    );
    return "changed";
  });
}
