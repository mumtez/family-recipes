import { query, transaction } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { holdRecipe } from "#lib/queries/recipes.ts";

export type AverageStars = { average: number; count: number };

/** The average to one decimal place, or undefined when nobody has rated the recipe. */
export async function findAverageStars(recipeId: number): Promise<AverageStars | undefined> {
  const [found] = await query<AverageStars>(
    `SELECT round(avg(stars), 1)::float AS average, count(*)::integer AS count
       FROM ratings
      WHERE recipe_id = $1
     HAVING count(*) > 0`,
    [recipeId],
  );
  return found;
}

/** The stars one account gave. Only ever show them to that account. */
export async function findStarsFrom(accountId: number, recipeId: number): Promise<number | undefined> {
  const [found] = await query<{ stars: number }>(
    "SELECT stars FROM ratings WHERE account_id = $1 AND recipe_id = $2",
    [accountId, recipeId],
  );
  return found?.stars;
}

/** Gives, changes or, with null, removes an account's rating. */
export function changeRating(
  accountId: number,
  recipeId: number,
  stars: number | null,
  statuses: RecipeStatus[],
): Promise<"changed" | "not found"> {
  return transaction(async (query) => {
    if (!(await holdRecipe(query, recipeId, statuses))) return "not found";
    if (stars === null) {
      await query("DELETE FROM ratings WHERE account_id = $1 AND recipe_id = $2", [accountId, recipeId]);
    } else {
      await query(
        `INSERT INTO ratings (account_id, recipe_id, stars) VALUES ($1, $2, $3)
         ON CONFLICT (recipe_id, account_id) DO UPDATE SET stars = excluded.stars`,
        [accountId, recipeId, stars],
      );
    }
    return "changed";
  });
}
