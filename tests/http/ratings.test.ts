import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createRecipe, db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const rate = (recipe: { id: number }, stars: string, headers: Headers) =>
  submitForm(`/recipes/${recipe.id}`, "Save my rating", { stars }, { headers });
const removeRating = (recipe: { id: number }, headers: Headers) =>
  submitForm(`/recipes/${recipe.id}`, "Remove my rating", {}, { headers });

async function open(recipe: { id: number }, headers: Headers = {}) {
  return (await request(`/recipes/${recipe.id}`, { headers })).text();
}

/** "4.5 out of 5, from 6 ratings", or undefined when the page shows no average. */
const averageIn = (html: string) => /[\d.]+ out of 5, from \d+ ratings?/.exec(html)?.[0];
const chosenIn = (html: string) => {
  const radio = (html.match(/<input\b[^>]*type="radio"[^>]*>/g) ?? []).find((tag) => tag.includes("checked"));
  return radio && /value="(\d)"/.exec(radio)?.[1];
};

test("everyone sees the average and the number of ratings, and nothing before the first one", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");
  expect(await open(recipe)).not.toContain("out of 5");
  expect(await open(recipe, headers)).not.toContain("out of 5");

  await rate(recipe, "4", headers);
  expect(averageIn(await open(recipe))).toBe("4 out of 5, from 1 rating");

  await rate(recipe, "5", (await signInAs("contributor")).headers);
  expect(averageIn(await open(recipe))).toBe("4.5 out of 5, from 2 ratings");

  await rate(recipe, "5", (await adminWithSecondStep()).headers);
  for (const who of ["visitor", "member", "contributor", "admin with only a password"] as const) {
    expect(averageIn(await open(recipe, await headersOf(who))), who).toBe("4.7 out of 5, from 3 ratings");
  }
});

test("an account has one rating, which it can change and remove, and the answer already shows it", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");
  await rate(recipe, "5", (await signInAs("member")).headers);

  const first = await (await rate(recipe, "2", headers)).text();
  expect(averageIn(first)).toBe("3.5 out of 5, from 2 ratings");
  expect(first).toContain("You gave this recipe 2 stars.");
  expect(chosenIn(first)).toBe("2");

  const changed = await (await rate(recipe, "1", headers)).text();
  expect(averageIn(changed)).toBe("3 out of 5, from 2 ratings");
  expect(changed).toContain("You gave this recipe 1 star.");

  const removed = await (await removeRating(recipe, headers)).text();
  expect(averageIn(removed)).toBe("5 out of 5, from 1 rating");
  expect(removed).toContain("You have not rated this recipe.");
  expect(chosenIn(removed)).toBeUndefined();
  expect(removed).not.toContain("Remove my rating");
});

test("ratings sent at the same moment by one account leave one rating", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");

  const answers = await Promise.all(Array.from({ length: 8 }, () => rate(recipe, "3", headers)));

  expect(answers.map(({ status }) => status)).toEqual(Array(8).fill(200));
  expect(averageIn(await open(recipe))).toBe("3 out of 5, from 1 rating");
});

test("nobody, the admin included, is told who gave a rating", async () => {
  const recipe = await createRecipe();
  const { account, headers } = await signInAs("member");
  await rate(recipe, "2", headers);

  for (const reader of [{}, (await signInAs("member")).headers, (await adminWithSecondStep()).headers]) {
    const html = await open(recipe, reader);
    expect(averageIn(html)).toBe("2 out of 5, from 1 rating");
    expect(html).not.toContain(account.display_name);
    expect(html).not.toContain(account.email);
    expect(html).not.toContain("You gave this recipe");
    expect(chosenIn(html)).toBeUndefined();
  }
});

test.each(["visitor", "admin with only a password"] as const)("a %s cannot rate, not even past the page", async (who) => {
  const recipe = await createRecipe();
  const member = await signInAs("member");
  await rate(recipe, "4", member.headers);
  const refused = { Cookie: "", ...(await headersOf(who)) };
  expect(await open(recipe, refused)).not.toMatch(/Save my rating|Your rating/);

  for (const [button, fields] of [["Save my rating", { stars: "1" }], ["Remove my rating", {}]] as const) {
    const response = await submitForm(`/recipes/${recipe.id}`, button, fields, {
      headers: member.headers,
      changeHeaders: refused,
    });
    expect(response.status, button).toBe(303);
    expect(response.headers.get("Location"), button).toBe("/sign-in");
  }
  expect(averageIn(await open(recipe))).toBe("4 out of 5, from 1 rating");
});

test("only 1 to 5 whole stars are accepted", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");

  for (const stars of ["", "0", "6", "-1", "4.5", "5 ", "many"]) {
    const html = await (await rate(recipe, stars, headers)).text();
    expect(html, stars).toContain("Choose 1 to 5 stars first.");
    expect(averageIn(html), stars).toBeUndefined();
  }
});

test("a signed-in member can rate a draft, and visitors still find nothing there", async () => {
  const draft = await createRecipe({ status: "draft" });

  const html = await (await rate(draft, "5", (await signInAs("member")).headers)).text();

  expect(averageIn(html)).toBe("5 out of 5, from 1 rating");
  expect((await request(`/recipes/${draft.id}`)).status).toBe(404);
});

test("rating a recipe that does not exist is not found", async () => {
  const recipe = await createRecipe();
  const { headers } = await signInAs("member");
  await rate(recipe, "5", headers);

  for (const recipeId of ["999999999", "99999999999", "0", "x"]) {
    for (const [button, fields] of [["Save my rating", { stars: "1" }], ["Remove my rating", {}]] as const) {
      const response = await submitForm(`/recipes/${recipe.id}`, button, { ...fields, recipeId }, { headers });
      expect(response.status, `${button} ${recipeId}`).toBe(404);
    }
  }
  expect(averageIn(await open(recipe))).toBe("5 out of 5, from 1 rating");
});

test("a rating goes when its account or recipe is deleted for good", async () => {
  const recipe = await createRecipe();
  const { account, headers } = await signInAs("member");
  await rate(recipe, "1", headers);
  await rate(recipe, "5", (await signInAs("member")).headers);

  await db.query("DELETE FROM accounts WHERE id = $1", [account.id]);
  expect(averageIn(await open(recipe))).toBe("5 out of 5, from 1 rating");

  await db.query("DELETE FROM recipes WHERE id = $1", [recipe.id]);
  expect((await request(`/recipes/${recipe.id}`)).status).toBe(404);
});
