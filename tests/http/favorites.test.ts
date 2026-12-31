import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const add = (recipe: { id: number }, headers: Headers) =>
  submitForm(`/recipes/${recipe.id}`, "Add to favorites", {}, { headers });
const remove = (recipe: { id: number }, headers: Headers) =>
  submitForm(`/recipes/${recipe.id}`, "Remove from favorites", {}, { headers });

// Next answers a bare request for React data with a redirect, so that has to be followed.
const open = async (path: string, headers: Headers = {}) =>
  (await request(path, { headers, redirect: "follow" })).text();

/** The recipes listed in the contents at an address. */
async function listed(path: string, headers: Headers = {}) {
  const contents = (await open(path, headers)).split(/<aside|<main id="page"/)[0] ?? "";
  return [...contents.matchAll(/<li><a [^>]*href="\/recipes\/(\d+)[?"]/g)].map(([, id]) => Number(id));
}

/**
 * Everything a page sends, without its random names, and without the numbers, order and pieces
 * React sends its lines in, which depend on what happens to be ready first.
 */
const steady = (html: string) =>
  html
    .replace(/"\]\)<\/script><script[^>]*>self\.__next_f\.push\(\[1,"/g, "")
    .replaceAll('\\"', '"')
    .replaceAll("\\n", "\n")
    .replace(/nonce(="|":")[^"]+/g, "")
    .replace(/"[\w-]{21}[vm]"/g, "")
    .replace(/^[0-9a-f]+:/gm, "")
    .replace(/"\$[A-Z@]?[0-9a-f]+"/g, '"$"')
    .split("\n")
    .toSorted()
    .join("\n");

test.each(["member", "contributor", "admin"] as const)("a %s adds favorites and sees only those", async (role) => {
  const { headers } = role === "admin" ? await adminWithSecondStep() : await signInAs(role);
  const first = await createRecipe({ title: "A favorite" });
  const second = await createRecipe({ title: "B favorite" });
  await createRecipe();

  const added = await (await add(first, headers)).text();
  expect(added).toContain("This is one of your favorites.");
  await add(second, headers);
  expect(await listed("/?favorites=yes", headers)).toEqual([first.id, second.id]);
  expect(await listed(`/recipes/${first.id}?favorites=yes`, headers)).toEqual([first.id, second.id]);
  expect(await open("/?favorites=yes", headers)).toMatch(/<input[^>]*name="favorites"[^>]*checked=""/);

  const removed = await (await remove(first, headers)).text();
  expect(removed).not.toContain("This is one of your favorites.");
  expect(removed).toContain("Add to favorites");
  expect(await listed("/?favorites=yes", headers)).toEqual([second.id]);
});

test("adding a favorite twice, even at the same moment, or removing it twice is harmless", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");

  const adding = await Promise.all(Array.from({ length: 8 }, () => add(recipe, headers)));
  expect(adding.map(({ status }) => status)).toEqual(Array(8).fill(200));
  expect(await listed("/?favorites=yes", headers)).toEqual([recipe.id]);

  const removing = await Promise.all(Array.from({ length: 2 }, () => remove(recipe, headers)));
  expect(removing.map(({ status }) => status)).toEqual([200, 200]);
  expect(await listed("/?favorites=yes", headers)).toEqual([]);
});

test("someone's favorites change nothing in what anybody else is sent", async () => {
  const person = await createPerson();
  const recipe = await createRecipe({ person_id: person.id });
  const readers = {
    visitor: {},
    member: (await signInAs("member")).headers,
    contributor: (await signInAs("contributor")).headers,
    admin: (await adminWithSecondStep()).headers,
    "admin with only a password": await headersOf("admin with only a password"),
  };
  const owner = await signInAs("member");
  // As a page, and as the data React asks for when a link is followed.
  const requests = [
    `/recipes/${recipe.id}?person=${person.id}`,
    `/recipes/${recipe.id}?person=${person.id}&favorites=yes`,
    `/people/${person.id}?person=${person.id}`,
  ].flatMap((path) => [{}, { RSC: "1" }].map((as) => ({ path, as: as as Headers })));

  for (const [who, headers] of Object.entries(readers)) {
    for (const { path, as } of requests) {
      const read = async () => steady(await open(path, { ...headers, ...as }));
      // Other tests add people at the same time, and every page lists those. Compare again until
      // they are done: a favorite that shows would make a difference every time.
      await expect
        .poll(
          async () => {
            await remove(recipe, owner.headers).catch(() => undefined);
            const before = await read();
            await add(recipe, owner.headers);
            return before.includes(recipe.title) && (await read()) === before;
          },
          { timeout: 60_000, interval: 10, message: `${who} ${path} ${JSON.stringify(as)}` },
        )
        .toBe(true);
    }
  }
  expect(await open(`/recipes/${recipe.id}`, owner.headers)).toContain("This is one of your favorites.");
}, 120_000);

test("only signed-in people are offered favorites, and others who ask for them get the usual list", async () => {
  const person = await createPerson();
  const soup = await createRecipe({ person_id: person.id, category: "Soups" });
  const bread = await createRecipe({ person_id: person.id, category: "Breads" });

  for (const who of ["visitor", "admin with only a password"] as const) {
    const headers = await headersOf(who);
    for (const path of ["/", `/recipes/${soup.id}`, "/?favorites=yes"]) {
      expect(await open(path, headers), `${who} ${path}`).not.toMatch(/Only my favorites|Add to favorites|Your favorites/);
    }
    expect(await listed("/?favorites=yes", headers), who).toEqual(expect.arrayContaining([soup.id, bread.id]));
    expect(await open("/?favorites=yes", headers), who).not.toMatch(/recipes match\.|Show all recipes/);
    expect((await listed(`/?favorites=yes&person=${person.id}`, headers)).toSorted(), who).toEqual([soup.id, bread.id]);
  }
  expect(await open("/", (await signInAs("member")).headers)).toContain("Only my favorites");
});

test.each(["visitor", "admin with only a password"] as const)("a %s cannot change favorites past the page", async (who) => {
  const recipe = await createRecipe();
  const other = await createRecipe();
  const member = await signInAs("member");
  await add(recipe, member.headers);
  const options = { headers: member.headers, changeHeaders: { Cookie: "", ...(await headersOf(who)) } };

  for (const response of [
    await submitForm(`/recipes/${other.id}`, "Add to favorites", {}, options),
    await submitForm(`/recipes/${recipe.id}`, "Remove from favorites", {}, options),
  ]) {
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/sign-in");
  }
  expect(await listed("/?favorites=yes", member.headers)).toEqual([recipe.id]);
});

test("favorites narrow together with search, person and category", async () => {
  const { headers } = await signInAs("member");
  const person = await createPerson();
  const wanted = await createRecipe({ person_id: person.id, category: "Soups", ingredients: ["Chervil"] });
  const otherWord = await createRecipe({ person_id: person.id, category: "Soups" });
  const otherCategory = await createRecipe({ person_id: person.id, category: "Mains", ingredients: ["Chervil"] });
  const otherPerson = await createRecipe({ category: "Soups", ingredients: ["Chervil"] });
  for (const recipe of [wanted, otherWord, otherCategory, otherPerson]) await add(recipe, headers);
  await createRecipe({ person_id: person.id, category: "Soups", ingredients: ["Chervil"] });

  const html = await open(`/?q=chervil&person=${person.id}&category=Soups&favorites=yes`, headers);
  expect(html).toContain("1 recipe matches.");
  expect(await listed(`/?q=chervil&person=${person.id}&category=Soups&favorites=yes`, headers)).toEqual([wanted.id]);
  expect(html).toMatch(new RegExp(`href="/recipes/${wanted.id}\\?[^"]*favorites=yes`));
});

test("an empty list of favorites says so kindly", async () => {
  const { headers } = await signInAs("member");
  const none = "You have no favorites yet. Open a recipe you like and choose “Add to favorites”.";
  expect(await open("/?favorites=yes", headers)).toContain(none);

  await add(await createRecipe(), headers);
  const html = await open("/?favorites=yes&q=nothinglikethis", headers);
  expect(html).toContain("None of your favorites match.");
  expect(html).toContain("Show all recipes");
});

test("any other value for the favorites filter is ignored", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");
  for (const value of ["", "no", "1", "yes%00", "true"]) {
    expect(await listed(`/?favorites=${value}`, headers), value).toContain(recipe.id);
  }
});

test("a draft can be a favorite, and stays hidden from visitors", async () => {
  const draft = await createRecipe({ status: "draft" });
  const { headers } = await signInAs("member");

  expect((await add(draft, headers)).status).toBe(200);

  expect(await listed("/?favorites=yes", headers)).toEqual([draft.id]);
  expect(await listed("/?favorites=yes")).not.toContain(draft.id);
});

test("a favorite that does not exist is not found", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");

  for (const recipeId of ["999999999", "99999999999", "x"]) {
    const response = await submitForm(`/recipes/${recipe.id}`, "Add to favorites", { recipeId }, { headers });
    expect(response.status, recipeId).toBe(404);
  }
});

test("a favorite does not stop its recipe or account from being deleted for good", async () => {
  const [recipe, kept] = [await createRecipe(), await createRecipe()];
  const { account, headers } = await signInAs("member");
  await add(recipe, headers);
  await add(kept, headers);

  await db.query("DELETE FROM recipes WHERE id = $1", [recipe.id]);
  expect(await listed("/?favorites=yes", headers)).toEqual([kept.id]);

  await db.query("DELETE FROM accounts WHERE id = $1", [account.id]);
  expect((await request(`/recipes/${kept.id}`, { headers })).status).toBe(200);
});
