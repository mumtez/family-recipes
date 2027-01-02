import { createAccount } from "./accounts.ts";
import { db } from "./data.ts";

/** Gives a recipe these ratings, each from a new account. */
export async function addRatings(recipe: { id: number }, ...stars: number[]) {
  for (const each of stars) {
    const account = await createAccount("member");
    await db.query("INSERT INTO ratings (account_id, recipe_id, stars) VALUES ($1, $2, $3)", [account.id, recipe.id, each]);
  }
}
