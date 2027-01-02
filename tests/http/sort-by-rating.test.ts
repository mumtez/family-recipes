import { expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, putInTrash, unique } from "../support/data.ts";
import { request } from "../support/http.ts";
import { addRatings } from "../support/ratings.ts";

/** The contents at an address, without the page beside them. */
async function contents(path: string, headers: Record<string, string> = {}) {
  const response = await request(path, { headers });
  expect(response.status).toBe(200);
  return (await response.text()).split(/<aside|<main id="page"/)[0] ?? "";
}

const listed = (html: string) =>
  [...html.matchAll(/<li><a [^>]*href="\/recipes\/(\d+)[?"]/g)].map(([, id]) => Number(id));

/** Recipes of one person, in the order they belong in when sorted by rating. */
async function ratedRecipes() {
  const person = await createPerson({ name: unique("Teta") });
  const add = (title: string, category: string, ingredients = ["Salt"]) =>
    createRecipe({ person_id: person.id, title, category, ingredients });
  const best = await add("Z best", "Sweets", ["Sumac"]);
  const often = await add("Y rated twice", "Soups", ["Sumac"]);
  const onceA = await add("A rated once", "Mains");
  const onceB = await add("B rated once", "Soups");
  const worst = await add("A worst", "Soups", ["Sumac"]);
  const unratedA = await add("A unrated", "Mains", ["Sumac"]);
  const unratedB = await add("B unrated", "Breads");
  await addRatings(best, 5, 4);
  await addRatings(often, 4, 4);
  await addRatings(onceA, 4);
  await addRatings(onceB, 4);
  await addRatings(worst, 1);
  return { person, best, often, onceA, onceB, worst, unratedA, unratedB };
}

const ids = (...recipes: { id: number }[]) => recipes.map(({ id }) => id);

test("a visitor sorts by rating: the best first, then the most rated, then by title, and unrated ones last", async () => {
  const { person, best, often, onceA, onceB, worst, unratedA, unratedB } = await ratedRecipes();

  const html = await contents(`/?person=${person.id}&sort=rating`);

  expect(listed(html)).toEqual(ids(best, often, onceA, onceB, worst, unratedA, unratedB));
  expect(html.match(/<h2>[^<]*/g)).toEqual(["<h2>Highest rated first"]);
  expect(html).toContain("4.5 out of 5, from 2 ratings");
  expect(html).toContain("4 out of 5, from 1 rating<");
  expect(html.match(/No ratings yet/g)).toHaveLength(2);
  expect(html).toMatch(/<option value="rating" selected="">/);
});

test("averages that look the same count as the same", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const fewer = await createRecipe({ person_id: person.id });
  const more = await createRecipe({ person_id: person.id });
  // 4.3333 and 4.3077 are both shown as 4.3.
  await addRatings(fewer, 5, 4, 4);
  await addRatings(more, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4);

  expect(listed(await contents(`/?person=${person.id}&sort=rating`))).toEqual(ids(more, fewer));
});

test("the usual order stays by category and shows no ratings", async () => {
  const { person, best, often, onceA, onceB, worst, unratedA, unratedB } = await ratedRecipes();

  for (const sort of ["", "&sort=", "&sort=nonsense"]) {
    const html = await contents(`/?person=${person.id}${sort}`);
    expect(listed(html).toSorted()).toEqual(ids(best, often, onceA, onceB, worst, unratedA, unratedB).toSorted());
    expect(html).toContain("<h2>Soups");
    expect(html).not.toContain("Highest rated first");
    expect(html).not.toContain("out of 5");
  }
});

test("sorting works with search, category and favorites, and beside an open recipe", async () => {
  const { person, best, often, onceB, worst, unratedA } = await ratedRecipes();
  const { account, headers } = await signInAs("member");
  for (const recipe of [worst, unratedA, best]) {
    await db.query("INSERT INTO favorites (account_id, recipe_id) VALUES ($1, $2)", [account.id, recipe.id]);
  }
  const from = `person=${person.id}&sort=rating`;

  expect(listed(await contents(`/?${from}&q=sumac`))).toEqual(ids(best, often, worst, unratedA));
  expect(listed(await contents(`/?${from}&category=Soups`))).toEqual(ids(often, onceB, worst));
  expect(listed(await contents("/?favorites=yes&sort=rating", headers))).toEqual(ids(best, worst, unratedA));
  expect(listed(await contents(`/recipes/${worst.id}?${from}&q=sumac`))).toEqual(ids(best, often, worst, unratedA));
});

test("the order can be undone without losing the filters, and the filters without losing the order", async () => {
  const { person } = await ratedRecipes();

  const html = await contents(`/?person=${person.id}&sort=rating`);

  expect(html).toMatch(new RegExp(`href="/\\?person=${person.id}"[^>]*>Sort by category<`));
  expect(html).toMatch(/href="\/\?sort=rating"[^>]*>Show all recipes</);
  const everything = await contents("/?sort=rating");
  expect(everything).not.toContain("Show all recipes");
  expect(everything).not.toContain("match.");
});

test("sorting shows drafts only to those who see them anyway, and nothing from the trash", async () => {
  const admin = await signInAs("contributor");
  const person = await createPerson({ name: unique("Teta") });
  const shown = await createRecipe({ person_id: person.id });
  const draft = await createRecipe({ person_id: person.id, status: "draft", entered_by: admin.account.id });
  const deleted = await createRecipe({ person_id: person.id });
  await addRatings(draft, 5);
  await addRatings(deleted, 5);
  await putInTrash(deleted, admin.account);
  const path = `/?person=${person.id}&sort=rating`;

  expect(listed(await contents(path))).toEqual(ids(shown));
  expect(listed(await contents(path, admin.headers))).toEqual(listed(await contents(`/?person=${person.id}`, admin.headers)).toSorted((a) => (a === draft.id ? -1 : 1)));
});
