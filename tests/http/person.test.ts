import { expect, test } from "vitest";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";

/** The open page, without the contents beside it. */
async function readPage(path: string) {
  const html = await (await request(path)).text();
  return /<main id="page".*?<\/main>/s.exec(html)?.[0] ?? "no page found";
}

test("a person's page shows their names, relation, story and recipes with descriptions", async () => {
  const person = await createPerson({
    name: unique("Teta"),
    arabic_name: "تيتا",
    relation: "Test grandmother",
    story: "Learned to cook by watching.",
  });
  const recipe = await createRecipe({
    person_id: person.id,
    arabic_title: "شوربة عدس",
    description: "Smooth and lemony.",
  });
  const other = await createRecipe();

  const html = await readPage(`/people/${person.id}`);

  expect(html).toContain(person.name);
  expect(html).toMatch(/lang="ar" dir="rtl"[^>]*>تيتا</);
  expect(html).toContain("Test grandmother");
  expect(html).toContain("Learned to cook by watching.");
  expect(html).toContain(`href="/recipes/${recipe.id}"`);
  expect(html).toContain(recipe.title);
  expect(html).toContain("شوربة عدس");
  expect(html).toContain("Smooth and lemony.");
  expect(html).not.toContain(other.title);
});

test("a recipe links to the person it comes from", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id });

  expect(await readPage(`/recipes/${recipe.id}`)).toContain(`href="/people/${person.id}"`);
});

test("a visitor sees no sign of a person's drafts", async () => {
  const person = await createPerson();
  const draft = await createRecipe({ person_id: person.id, status: "draft" });

  const response = await request(`/people/${person.id}`);
  const html = await response.text();

  expect(response.status).toBe(200);
  expect(html).not.toContain(draft.title);
  expect(html).toContain("No recipes yet.");
});

test("a missing person and a malformed address are not found", async () => {
  for (const id of [999_999_999, 99_999_999_999, "abc", "1%20OR%201=1"]) {
    expect((await request(`/people/${id}`)).status, String(id)).toBe(404);
  }
});
