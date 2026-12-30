import { expect, test } from "vitest";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";

test("a visitor reads a published recipe with its person and Arabic title", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({
    person_id: person.id,
    title: unique("Lentil soup"),
    arabic_title: "شوربة عدس",
    ingredients: ["A handful of lentils", "Salt"],
    steps: ["Simmer the lentils.", "Season and serve."],
  });

  const response = await request(`/recipes/${recipe.id}`);
  const html = await response.text();

  expect(response.status).toBe(200);
  expect(html).toContain(recipe.title);
  expect(html).toContain(person.name);
  expect(html).toMatch(/<[^>]*lang="ar"[^>]*dir="rtl"[^>]*>شوربة عدس</);
  expect(html).toContain("A handful of lentils");
  expect(html.indexOf("Simmer the lentils.")).toBeLessThan(html.indexOf("Season and serve."));
});

test("the sample recipe shows on a site that loaded the sample data", async () => {
  // The test script loads the sample data first, into an empty database.
  const html = await (await request("/recipes/1")).text();

  expect(html).toContain("Mujadara");
  expect(html).toContain("مجدرة");
  expect(html).toContain("Tayta");
});

test("opening the site leads to the newest published recipe", async () => {
  const recipe = await createRecipe();
  await createRecipe({ status: "draft" });

  const home = await request("/");
  expect(home.status).toBe(307);
  const address = home.headers.get("Location") ?? "";
  // Another test may add a newer one meanwhile. A draft would be not found.
  expect(Number(/^\/recipes\/(\d+)$/.exec(address)?.[1])).toBeGreaterThanOrEqual(recipe.id);
  expect((await request(address)).status).toBe(200);
});

test("a draft, a missing recipe and a malformed address are all not found", async () => {
  const draft = await createRecipe({ status: "draft" });

  for (const id of [draft.id, 999_999_999, 99_999_999_999, "abc", "1%20OR%201=1"]) {
    const response = await request(`/recipes/${id}`);
    expect(response.status, String(id)).toBe(404);
    expect(await response.text()).not.toContain(draft.title);
  }
});

test("text that looks like HTML is shown as plain text", async () => {
  const recipe = await createRecipe({ description: "<img src=x onerror=alert(1)>" });

  const html = await (await request(`/recipes/${recipe.id}`)).text();

  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).not.toContain("<img src=x");
});
