import { expect, test } from "vitest";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";

type Filters = { q?: string; person?: string | number; category?: string };

/** The addresses of the recipes listed in the contents, whichever page is open. */
async function find(filters: Filters, path = "/") {
  const response = await request(`${path}?${new URLSearchParams(filters as Record<string, string>)}`);
  expect(response.status).toBe(200);
  // The home page also suggests its newest recipe, after the contents.
  const contents = (await response.text()).split(/<aside|<main id="page"/)[0] ?? "";
  return [...contents.matchAll(/<li><a [^>]*href="\/recipes\/(\d+)[?"]/g)].map(([, id]) => Number(id));
}

test("a visitor finds a recipe by part of its title, Arabic title, person or ingredients", async () => {
  const person = await createPerson({ name: unique("Teta Searchable"), arabic_name: "ستي الباحثة" });
  const recipe = await createRecipe({
    person_id: person.id,
    title: unique("Quincewood stew"),
    arabic_title: "يخنة السفرجلية",
    ingredients: ["A handful of dried barberries", "Salt"],
  });
  const other = await createRecipe();

  for (const q of ["quinceWOOD", "سفرجل", "SEARCHable", "الباحث", "barberr", "searchable  salt quince"]) {
    const found = await find({ q });
    expect(found, q).toContain(recipe.id);
    expect(found, q).not.toContain(other.id);
  }
});

test.each([
  ["vowel marks", "مُجَدَّرَة", "مجدرة"],
  ["vowel marks left out", "مجدرة", "مُجَدَّرَة"],
  ["stretched letters", "مجـــدرة", "مجدرة"],
  ["alef with hamza or madda", "أرز إسلامي آخر ٱلبيت", "ارز اسلامي اخر البيت"],
  ["plain alef", "ارز", "أُرز"],
  ["final ya and alef maksura", "حلوى شامي", "حلوي شامى"],
  ["hamza on ya and waw", "فطائر لؤلؤ", "فطاير لولو"],
  ["Persian keyboard letters", "کبة شامی", "كبة شامي"],
  ["ta marbuta and ha", "كبة", "كبه"],
  ["an invisible direction mark", "كبة", "‏كبة"],
  ["accents", "Crème brûlée", "creme BRULEE"],
  ["accents left out", "Jalapeno", "jalapeño"],
  ["accents typed as separate characters", "Café", "Café"],
  ["curly apostrophes", "Za’atar", "za'atar"],
  ["apostrophes left out", "Ma’amoul", "maamoul"],
])("search ignores %s", async (_, written, typed) => {
  const person = await createPerson({ name: unique("Teta") });
  const inTitle = await createRecipe({ person_id: person.id, title: written });
  const inIngredients = await createRecipe({ person_id: person.id, ingredients: ["Salt", written] });
  const other = await createRecipe({ person_id: person.id });

  // Narrowed to one person, so the sample recipes cannot get in the way.
  const found = await find({ q: typed, person: person.id });

  expect(found.toSorted()).toEqual([inTitle.id, inIngredients.id].toSorted());
  expect(found).not.toContain(other.id);
});

test("signs that mean something to the database are only text", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id, ingredients: ["100% rye_flour \\ water"] });
  await createRecipe({ person_id: person.id });

  for (const q of ["100%", "%", "_", "\\", "rye_flour"]) {
    expect(await find({ q, person: person.id }), q).toEqual([recipe.id]);
  }
  for (const q of ["r%e", "ry_", "' OR 1=1 --"]) {
    expect(await find({ q, person: person.id }), q).toEqual([]);
  }
});

test("person, category and search narrow the contents together, and the form shows them after a reload", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const wanted = await createRecipe({ person_id: person.id, category: "Soups", ingredients: ["Sorrel"] });
  await createRecipe({ person_id: person.id, category: "Soups" });
  await createRecipe({ person_id: person.id, category: "Mains", ingredients: ["Sorrel"] });
  const elsewhere = await createRecipe({ category: "Soups", ingredients: ["Sorrel"] });
  const filters = { q: "sorrel", person: person.id, category: "Soups" };

  expect(await find(filters)).toEqual([wanted.id]);
  expect(await find({ category: "Soups", q: "sorrel" })).toEqual(expect.arrayContaining([wanted.id, elsewhere.id]));

  const html = await (await request(`/?q=sorrel&person=${person.id}&category=Soups`)).text();
  expect(html).toMatch(/<input[^>]*name="q"[^>]*value="sorrel"/);
  expect(html).toMatch(new RegExp(`<option value="${person.id}" selected=""`));
  expect(html).toMatch(/<option selected="">Soups</);
});

test("the filters stay when a recipe or person is open, and links in the book keep them", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id });
  await createRecipe();
  const filters = `?person=${person.id}`;

  for (const path of [`/recipes/${recipe.id}`, `/people/${person.id}`]) {
    expect(await find({ person: person.id }, path), path).toEqual([recipe.id]);
    const html = await (await request(path + filters)).text();
    expect(html).toMatch(new RegExp(`href="/\\${filters}"[^>]*>Back to contents`));
    const page = /<main id="page".*?<\/main>/s.exec(html)?.[0];
    expect(page).toContain(path.startsWith("/people") ? `/recipes/${recipe.id}${filters}"` : `/people/${person.id}${filters}"`);
  }
});

test("a search with no match says so and offers a way back to every recipe", async () => {
  const recipe = await createRecipe();

  for (const path of ["/", `/recipes/${recipe.id}`]) {
    const html = await (await request(`${path}?q=nothinglikethis`)).text();
    expect(html).toContain("No recipes match.");
    expect(html).toMatch(new RegExp(`href="${path}"[^>]*>Show all recipes<`));
  }
  expect(await (await request("/")).text()).not.toContain("Show all recipes");
});

test("a visitor's search shows no sign of a draft", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const draft = await createRecipe({
    person_id: person.id,
    title: "Hiddenwort pie",
    arabic_title: "فطيرة مخفية",
    ingredients: ["Hiddenroot"],
    category: "Sweets",
    status: "draft",
  });

  for (const query of ["q=hiddenwort", "q=مخفيه", "q=hiddenroot", `person=${person.id}`, `person=${person.id}&category=Sweets`]) {
    const html = await (await request(`/?${query}`)).text();
    expect(html, query).toContain("No recipes match.");
    expect(html, query).not.toContain(draft.title);
    expect(html, query).not.toContain(`/recipes/${draft.id}`);
  }
});

test("filters that cannot be used are ignored", async () => {
  const recipe = await createRecipe({ category: "Soups" });

  for (const query of ["q=", "q=%20&person=&category=", "person=abc", "person=99999999999", "category=Nonsense", "q=%00", "q=’"]) {
    const response = await request(`/?${query}`);
    expect(response.status, query).toBe(200);
    expect(await response.text(), query).toContain(`/recipes/${recipe.id}`);
  }
  for (const query of ["q=nothinglikethis&q=again", `q=${"nothing ".repeat(500)}`, "person=999999999", "q=%FF%F0"]) {
    const response = await request(`/?${query}`);
    expect(response.status, query.slice(0, 40)).toBe(200);
    expect(await response.text()).toContain("No recipes match.");
  }
});

test("an address with no page is still not found", async () => {
  for (const path of ["/nothing-here", "/nothing/here?q=salt", "/recipes", "/people"]) {
    expect((await request(path)).status, path).toBe(404);
  }
});

test("text in the search box that looks like HTML stays text", async () => {
  const html = await (await request(`/?q=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`)).text();
  expect(html).not.toContain("<img src=x");
});
