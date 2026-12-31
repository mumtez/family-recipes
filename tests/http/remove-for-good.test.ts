import { expect, test } from "vitest";
import { addEarlierVersion, createRecipe, db, insert, putInTrash } from "../support/data.ts";
import { request } from "../support/http.ts";
import { startSecondSite } from "../support/second-site.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

// What is removed for good has no page to look at, so these tests ask the database.
async function kept(ids: number[]): Promise<number[]> {
  const { rows } = await db.query<{ id: number }>("SELECT id FROM recipes WHERE id = ANY ($1) ORDER BY id", [ids]);
  return rows.map(({ id }) => id);
}

test("after 30 days a recipe is removed for good with all that belongs to it, even by two sites starting at once", async () => {
  const { account, headers } = await adminWithSecondStep();
  const old = await Promise.all(Array.from({ length: 20 }, () => createRecipe()));
  const ids = old.map(({ id }) => id);
  for (const recipe of old) {
    await insert("comments", { recipe_id: recipe.id, account_id: account.id, text: "Sample comment" });
    await db.query("INSERT INTO ratings (account_id, recipe_id, stars) VALUES ($1, $2, 4)", [account.id, recipe.id]);
    await db.query("INSERT INTO favorites (account_id, recipe_id) VALUES ($1, $2)", [account.id, recipe.id]);
    await addEarlierVersion(recipe);
    await putInTrash(recipe, account, 30);
  }
  const almost = await createRecipe();
  await putInTrash(almost, account, 29);
  const current = await createRecipe();

  // Starting is also what catches up after the site was off for a while.
  await Promise.all([startSecondSite(), startSecondSite()]);

  await expect.poll(() => kept(ids), { timeout: 10_000 }).toEqual([]);
  for (const table of ["comments", "ratings", "favorites", "recipe_versions"]) {
    const { rowCount } = await db.query(`SELECT FROM ${table} WHERE recipe_id = ANY ($1)`, [ids]);
    expect(rowCount, table).toBe(0);
  }
  expect(await (await request("/admin/trash", { headers })).text()).toContain(almost.title);
  expect((await request(`/recipes/${current.id}`)).status).toBe(200);
});

test("the site starts even when old recipes cannot be removed", async () => {
  // This site finds a table of recipes that has no trash.
  await db.query(`
    CREATE SCHEMA no_trash;
    CREATE TABLE no_trash.recipes (id integer);
    GRANT USAGE ON SCHEMA no_trash TO recipes_app;
    GRANT ALL ON no_trash.recipes TO recipes_app`);

  const site = await startSecondSite("no_trash");

  expect((await fetch(`${site}/sign-in`)).status).toBe(200);
});
