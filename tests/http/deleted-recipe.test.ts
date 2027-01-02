import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { addEarlierVersion, createPerson, createRecipe, db, insert, putInTrash, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { createMeal } from "../support/meals.ts";
import { uploadTo } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const readers = ["visitor", "member", "the contributor who entered it", "admin", "admin with only a password"] as const;

async function reader(who: (typeof readers)[number]): Promise<{ id?: number; headers: Headers }> {
  if (who === "admin" || who === "the contributor who entered it") {
    const { account, headers } = who === "admin" ? await adminWithSecondStep() : await signInAs("contributor");
    return { id: account.id, headers };
  }
  return { headers: await headersOf(who) };
}

/**
 * Every page that lists recipes or people, at addresses where this one shows. Add new ones here:
 * the test below is what notices a page that still shows deleted recipes.
 */
const placesOf = (recipe: { id: number; person_id: number; title: string }) => ({
  recipe: `/recipes/${recipe.id}`,
  person: `/people/${recipe.person_id}`,
  contents: "/",
  "contents beside another page": "/recipes/1",
  "title search": `/?q=${encodeURIComponent(recipe.title)}`,
  "ingredient search": "/?q=zanzibar",
  "person filter": `/?person=${recipe.person_id}`,
  "category filter": "/?category=Breads",
});

test.each(readers)("for a %s a deleted recipe is gone from every page", async (who) => {
  const { id, headers } = await reader(who);
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({
    person_id: person.id,
    title: unique("Deleted"),
    category: "Breads",
    ingredients: ["1 cup zanzibar"],
    ...(who === "the contributor who entered it" && id !== undefined && { entered_by: id }),
  });
  const { account } = await signInAs("contributor");
  const places: Record<string, string> = placesOf(recipe);
  if (who !== "visitor" && who !== "admin with only a password") {
    if (id !== undefined) await insertFavorite(id, recipe.id);
    if (id !== undefined) places.favorites = "/?favorites=yes";
  }
  if (who !== "visitor" && who !== "admin with only a password") {
    // A day that no other test's meal is after, so that it is on the first page.
    const meal = await createMeal({ account_id: account.id, eaten_on: "2099-01-01", recipes: [recipe] });
    places.meal = `/meals/${meal.id}`;
    places.meals = "/meals";
  }
  if (who === "admin") {
    await addEarlierVersion(recipe);
    places.versions = `/recipes/${recipe.id}/versions`;
    places["earlier version"] = `/recipes/${recipe.id}/versions/1`;
  }
  // What was searched for is still in the search field.
  const read = async (path: string) => {
    const page = await request(path, { headers });
    return { status: page.status, html: (await page.text()).replaceAll(`value="${recipe.title}"`, "") };
  };
  for (const [name, path] of Object.entries(places)) expect((await read(path)).html, name).toContain(`>${recipe.title}<`);

  await putInTrash(recipe, account);

  for (const [name, path] of Object.entries(places)) {
    const { html } = await read(path);
    expect(html, name).not.toContain(`>${recipe.title}<`);
    expect(html, name).not.toContain(`/recipes/${recipe.id}"`);
  }
  const page = await read(`/recipes/${recipe.id}`);
  expect(page.status).toBe(404);
  // The title in the browser's tab goes too.
  expect(page.html).not.toContain(recipe.title);
  for (const page of ["edit", "photos"]) {
    expect((await read(`/recipes/${recipe.id}/${page}`)).status, page).toBe(404);
  }
});

const insertFavorite = (account_id: number, recipe_id: number) =>
  db.query("INSERT INTO favorites (account_id, recipe_id) VALUES ($1, $2)", [account_id, recipe_id]);

test("someone whose only published recipe is deleted is gone for visitors, but not for the family", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id });
  const { account, headers } = await signInAs("contributor");
  const link = `href="/people/${person.id}"`;
  expect(await (await request("/")).text()).toContain(link);

  await putInTrash(recipe, account);

  expect((await request(`/people/${person.id}`)).status).toBe(404);
  const home = await (await request("/")).text();
  expect(home).not.toContain(link);
  expect(home).not.toContain(person.name);
  expect((await request(`/people/${person.id}`, { headers })).status).toBe(200);
});

/** Every form that changes something about a recipe. A new one belongs here too. */
const changes: { button: string; fields?: Record<string, string>; draft?: true; page?: string }[] = [
  { button: "Add comment", fields: { text: "Too late" } },
  { button: "Save comment", fields: { text: "Too late" } },
  { button: "Delete comment" },
  { button: "Save my rating", fields: { stars: "5" } },
  { button: "Remove my rating" },
  { button: "Remove from favorites" },
  { button: "Delete recipe" },
  { button: "Save as draft", draft: true, page: "/edit" },
  { button: "Publish", draft: true, page: "/edit" },
  { button: "Add photo", page: "/photos" },
  { button: "Make main photo", page: "/photos" },
  { button: "Move earlier", page: "/photos" },
  { button: "Move later", page: "/photos" },
  { button: "Save caption", fields: { caption: "Too late" }, page: "/photos" },
  { button: "Remove photo", page: "/photos" },
  { button: "Save changes", fields: { title: "Too late" }, page: "/edit" },
  { button: "Hide from visitors and save as a draft", page: "/edit" },
  { button: "Restore this version", page: "/versions/1" },
];

test.each(changes)("“$button” on a page that was open answers “not found” once the recipe is deleted", async ({ button, fields, draft, page = "" }) => {
  const { account, headers } = await adminWithSecondStep();
  const recipe = await createRecipe({ entered_by: account.id, ...(draft && { status: "draft" }) });
  const comment = await insert("comments", { recipe_id: recipe.id, account_id: account.id, text: "Sample comment" });
  await db.query("INSERT INTO ratings (account_id, recipe_id, stars) VALUES ($1, $2, 3)", [account.id, recipe.id]);
  await insertFavorite(account.id, recipe.id);
  if (page === "/photos") for (let sent = 0; sent < 2; sent++) await uploadTo(recipe, await jpeg(), headers);
  await addEarlierVersion(recipe);
  const everything = async () => {
    const { rows } = await db.query(
      `SELECT to_jsonb(recipes) - 'deleted_at' AS recipe, (SELECT jsonb_agg(comments) FROM comments WHERE recipe_id = $1) AS comments,
              (SELECT jsonb_agg(recipe_versions) FROM recipe_versions WHERE recipe_id = $1) AS versions,
              (SELECT jsonb_agg(photos) FROM photos WHERE recipe_id = $1) AS photos,
              (SELECT jsonb_agg(ratings) FROM ratings WHERE recipe_id = $1) AS ratings,
              (SELECT jsonb_agg(favorites) FROM favorites WHERE recipe_id = $1) AS favorites
         FROM recipes WHERE id = $1`,
      [recipe.id],
    );
    return rows;
  };
  let before: unknown;

  const answer = await submitForm(`/recipes/${recipe.id}${page}`, button, fields, {
    headers,
    beforeSending: async () => {
      await putInTrash(recipe, account);
      before = await everything();
    },
  });

  expect(answer.status).toBe(404);
  expect(JSON.stringify(before)).toContain(comment.text);
  expect(await everything()).toEqual(before);
});

test("“Add to favorites” on a page that was open answers “not found” once the recipe is deleted", async () => {
  const { account, headers } = await signInAs("member");
  const recipe = await createRecipe();

  const answer = await submitForm(`/recipes/${recipe.id}`, "Add to favorites", {}, {
    headers,
    beforeSending: () => putInTrash(recipe, account),
  });

  expect(answer.status).toBe(404);
});
