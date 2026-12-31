import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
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

test("a visitor sees no sign of a draft from someone with other recipes", async () => {
  const person = await createPerson();
  await createRecipe({ person_id: person.id });
  const draft = await createRecipe({ person_id: person.id, status: "draft" });

  expect(await readPage(`/people/${person.id}`)).not.toContain(draft.title);
});

test.each(["visitor", "admin with only a password"] as const)(
  "a %s does not learn of someone who has only drafts, or no recipes",
  async (who) => {
    const headers = await headersOf(who);
    const drafted = await createPerson({ name: unique("Teta Drafted") });
    const waiting = await createPerson({ name: unique("Teta Waiting") });
    const draft = await createRecipe({ person_id: drafted.id, status: "draft" });

    for (const person of [drafted, waiting]) {
      const page = await request(`/people/${person.id}`, { headers });
      expect(page.status).toBe(404);
      expect(await page.text()).not.toContain(person.name);
      const search = `q=${encodeURIComponent(person.name)}`;
      for (const path of ["/", "/recipes/1", `/?person=${person.id}`, `/?${search}`]) {
        const html = await (await request(path, { headers })).text();
        // What was searched for is still in the search field.
        expect(html.replaceAll(`value="${person.name}"`, ""), path).not.toContain(`>${person.name}<`);
        expect(html, path).not.toContain(`/people/${person.id}`);
        expect(html, path).not.toContain(draft.title);
      }
    }
  },
);

test("someone signed in finds a person who has only drafts, or no recipes", async () => {
  const { headers } = await signInAs("member");
  const drafted = await createPerson({ name: unique("Teta Drafted") });
  const waiting = await createPerson({ name: unique("Teta Waiting") });
  await createRecipe({ person_id: drafted.id, status: "draft" });

  const home = await (await request("/", { headers })).text();
  for (const person of [drafted, waiting]) {
    expect(home).toContain(`href="/people/${person.id}"`);
    expect(home).toContain(`<option value="${person.id}">${person.name}</option>`);
    expect((await request(`/people/${person.id}`, { headers })).status).toBe(200);
  }
});

test("a person appears to visitors with their first published recipe", async () => {
  const person = await createPerson({ name: unique("Teta") });
  expect((await request(`/people/${person.id}`)).status).toBe(404);

  await createRecipe({ person_id: person.id });

  expect((await request(`/people/${person.id}`)).status).toBe(200);
  expect(await (await request("/")).text()).toContain(`href="/people/${person.id}"`);
});

test("a missing person and a malformed address are not found", async () => {
  for (const id of [999_999_999, 99_999_999_999, "abc", "1%20OR%201=1"]) {
    expect((await request(`/people/${id}`)).status, String(id)).toBe(404);
  }
});
