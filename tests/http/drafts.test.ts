import { expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe } from "../support/data.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

test.each(["member", "contributor", "admin"] as const)("a %s sees drafts, marked as drafts", async (role) => {
  const { headers } = role === "admin" ? await adminWithSecondStep() : await signInAs(role);
  const person = await createPerson();
  const draft = await createRecipe({ person_id: person.id, status: "draft", ingredients: [], steps: [] });

  for (const path of ["/", `/people/${person.id}`, `/recipes/${draft.id}`]) {
    const response = await request(path, { headers });
    const html = await response.text();
    expect(response.status, path).toBe(200);
    expect(html, path).toContain(`${draft.title} (draft)`);
  }
});

test("a visitor gets the same answer for a draft as for nothing at all", async () => {
  const draft = await createRecipe({ status: "draft" });

  const response = await request(`/recipes/${draft.id}`);

  expect(response.status).toBe(404);
  expect(await response.text()).toContain("There is nothing at this address.");
});

test("an admin who gave only a password sees no more drafts than a visitor", async () => {
  const { headers } = await signInAs("admin");
  const person = await createPerson();
  const draft = await createRecipe({ person_id: person.id, status: "draft" });

  for (const path of ["/", `/people/${person.id}`]) {
    expect(await (await request(path, { headers })).text(), path).not.toContain(draft.title);
  }
  expect((await request(`/recipes/${draft.id}`, { headers })).status).toBe(404);
});

test("a published recipe is not marked as a draft", async () => {
  const { headers } = await signInAs("member");
  const recipe = await createRecipe();

  expect(await (await request(`/recipes/${recipe.id}`, { headers })).text()).not.toContain(`${recipe.title} (draft)`);
});
