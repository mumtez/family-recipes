import { expect, test } from "vitest";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";

const read = async (path: string) => (await request(path)).text();

/** The part of a page between a category's heading and the next heading. */
function section(html: string, heading: string): string {
  const start = html.indexOf(`>${heading}</h2>`);
  if (start === -1) return "";
  const end = html.indexOf("<h2", start);
  return html.slice(start, end === -1 ? undefined : end);
}

test("the contents list each published recipe under its category, with Arabic title and person", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const soup = await createRecipe({
    person_id: person.id,
    title: unique("Lentil soup"),
    arabic_title: "شوربة عدس",
    category: "Soups",
  });
  const bread = await createRecipe({ title: unique("Flatbread"), category: "Breads" });

  const response = await request("/");
  const html = await response.text();

  expect(response.status).toBe(200);
  const soups = section(html, "Soups");
  expect(soups).toContain(`href="/recipes/${soup.id}"`);
  expect(soups).toContain(soup.title);
  expect(soups).toMatch(/lang="ar" dir="rtl"[^>]*>شوربة عدس</);
  expect(soups).toContain(person.name);
  expect(soups).not.toContain(bread.title);
  expect(section(html, "Breads")).toContain(bread.title);
});

test("categories follow the fixed order, and recipes without one come last", async () => {
  await createRecipe({ category: "Drinks" });
  await createRecipe({ category: "Breakfast" });
  await createRecipe({ category: "Sides and dips" });
  const loose = await createRecipe({ category: null });

  const html = await read("/");

  const places = ["Breakfast", "Sides and dips", "Drinks", "More recipes"].map((heading) =>
    html.indexOf(`>${heading}</h2>`),
  );
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
  expect(section(html, "More recipes")).toContain(loose.title);
});

test("two people's versions of one dish are two lines", async () => {
  const title = unique("Mujadara");
  const first = await createRecipe({ title, category: "Mains" });
  const second = await createRecipe({ title, category: "Mains" });

  const mains = section(await read("/"), "Mains");

  expect(mains).toContain(`href="/recipes/${first.id}"`);
  expect(mains).toContain(`href="/recipes/${second.id}"`);
});

test("the contents link to each person and stay beside an open recipe, which is marked", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const open = await createRecipe({ person_id: person.id, category: "Mains" });
  const other = await createRecipe({ category: "Mains" });

  const html = await read(`/recipes/${open.id}`);

  expect(html).toContain(`href="/people/${person.id}"`);
  expect(html).toContain(`href="/recipes/${other.id}"`);
  expect(html.match(/<a [^>]*aria-current="page"[^>]*>/g)).toEqual([
    expect.stringContaining(`href="/recipes/${open.id}"`),
  ]);
});

test("a visitor never finds a draft in the contents or beside another recipe", async () => {
  const draft = await createRecipe({ status: "draft", category: "Mains" });
  const published = await createRecipe();

  for (const path of ["/", `/recipes/${published.id}`]) {
    const html = await read(path);
    expect(html, path).not.toContain(draft.title);
    expect(html, path).not.toContain(`/recipes/${draft.id}"`);
  }
});
