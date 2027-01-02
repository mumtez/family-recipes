import { expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";

const meta = (html: string, name: string) =>
  new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1];

test("a shared link shows the recipe's title and the beginning of its description", async () => {
  const recipe = await createRecipe({ title: unique("Lentils"), description: `Smooth and lemony.\n\nFor ${"cold ".repeat(60)}days.` });

  const html = await (await request(`/recipes/${recipe.id}?q=lentils`)).text();

  expect(meta(html, "og:title")).toBe(recipe.title);
  for (const name of ["description", "og:description"]) {
    expect(meta(html, name)).toMatch(/^Smooth and lemony\. For cold .*cold…$/);
    expect(meta(html, name)?.length).toBeLessThanOrEqual(161);
  }
});

test("without a description, a shared link says whose recipe it is", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id });

  expect(meta(await (await request(`/recipes/${recipe.id}`)).text(), "description")).toBe(`A recipe from ${person.name}`);
});

test("a draft gives nothing away to a visitor, and has no preview for whoever may read it", async () => {
  const { account, headers } = await signInAs("contributor");
  const draft = await createRecipe({ status: "draft", description: "Secretwort broth", entered_by: account.id });

  const visitors = await request(`/recipes/${draft.id}`);
  expect(visitors.status).toBe(404);
  const html = await visitors.text();
  expect(html).not.toContain("Secretwort");
  expect(html).not.toContain(draft.title);
  const own = await (await request(`/recipes/${draft.id}`, { headers })).text();
  expect(own).toContain("Secretwort");
  expect(meta(own, "og:title")).toBeUndefined();
  expect(meta(own, "description")).toBeUndefined();
});
