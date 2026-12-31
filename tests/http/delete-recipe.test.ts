import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createRecipe } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const open = async (recipe: { id: number }, headers: Headers = {}) => request(`/recipes/${recipe.id}`, { headers });

/** A contributor, with a published recipe and a draft they entered. */
async function cook() {
  const { account, headers } = await signInAs("contributor");
  const own = await createRecipe({ entered_by: account.id });
  const draft = await createRecipe({ entered_by: account.id, status: "draft" });
  return { account, headers, own, draft };
}

test("a contributor deletes a recipe they entered, published or not, after being told what happens", async () => {
  const { headers, own, draft } = await cook();

  for (const recipe of [own, draft]) {
    const page = await (await open(recipe, headers)).text();
    expect(page).toContain("The admin can bring it back for 30 days.");

    const answer = await submitForm(`/recipes/${recipe.id}`, "Delete recipe", {}, { headers });

    expect(answer.status).toBe(303);
    expect(answer.headers.get("Location")).toBe("/");
    expect((await open(recipe, headers)).status).toBe(404);
  }
});

test("the admin deletes any recipe, also one that no account entered", async () => {
  const { headers } = await adminWithSecondStep();
  const { own, draft } = await cook();

  for (const recipe of [own, draft, await createRecipe()]) {
    const answer = await submitForm(`/recipes/${recipe.id}`, "Delete recipe", {}, { headers });
    expect(answer.status).toBe(303);
    expect((await open(recipe, headers)).status).toBe(404);
  }
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)(
  "a %s cannot delete what others entered, or what no account entered",
  async (who) => {
    const { headers, own, draft } = await cook();
    const theirs = await headersOf(who);

    for (const recipe of [own, draft, await createRecipe()]) {
      expect(await (await open(recipe, theirs)).text()).not.toContain("Delete recipe");
      const sent = await submitForm(
        `/recipes/${own.id}`,
        "Delete recipe",
        { recipeId: String(recipe.id) },
        { headers, changeHeaders: theirs },
      );
      if (who === "visitor") expect(sent.headers.get("Location")).toBe("/sign-in");
      else expect(sent.status).toBe(404);
      expect((await open(recipe, headers)).status).toBe(200);
    }
  },
);

test.each(["member", "admin"] as const)(
  "someone who entered a recipe and is now a %s without the powers for it cannot delete it",
  async (role) => {
    const now = await signInAs(role);
    const own = await createRecipe({ entered_by: now.account.id });
    const mine = await signInAs("contributor");
    const page = await createRecipe({ entered_by: mine.account.id });

    expect(await (await open(own, now.headers)).text()).not.toContain("Delete recipe");
    const sent = await submitForm(
      `/recipes/${page.id}`,
      "Delete recipe",
      { recipeId: String(own.id) },
      { headers: mine.headers, changeHeaders: now.headers },
    );

    expect(sent.status).toBe(404);
    expect((await open(own)).status).toBe(200);
  },
);

test("deleting what is already deleted, or was never there, is not found", async () => {
  const { headers, own } = await cook();

  for (const recipeId of ["999999999", "99999999999", "abc", ""]) {
    const sent = await submitForm(`/recipes/${own.id}`, "Delete recipe", { recipeId }, { headers });
    expect(sent.status, recipeId).toBe(404);
  }
  const both = await Promise.all(
    [1, 2].map(() => submitForm(`/recipes/${own.id}`, "Delete recipe", {}, { headers }).catch(() => undefined)),
  );
  // The later one may already have found no page to delete it from.
  expect(both.filter((answer) => answer?.status === 303)).toHaveLength(1);
});

test("a recipe is not deleted from another site", async () => {
  const { headers, own } = await cook();

  const sent = await submitForm(
    `/recipes/${own.id}`,
    "Delete recipe",
    {},
    { headers, changeHeaders: { Origin: "https://elsewhere.example.com" } },
  );

  expect(sent.status).toBe(403);
  expect((await open(own, headers)).status).toBe(200);
});
