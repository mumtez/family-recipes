import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { addEarlierVersion, createPerson, createRecipe, db, insert, putInTrash, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const TRASH = "/admin/trash";
const read = async (path: string, headers: Headers) => (await request(path, { headers })).text();

/** The line about one recipe in the trash, as plain text. */
async function lineOf(recipe: { title: string }, headers: Headers): Promise<string | undefined> {
  const lines = (await read(TRASH, headers)).match(/<li\b.*?<\/li>/gs) ?? [];
  return lines.find((line) => line.includes(recipe.title))?.replace(/<!-- -->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

const restore = (recipe: { id: number }, headers: Headers, changeHeaders: Headers = {}) =>
  submitForm(TRASH, "Restore", { recipeId: String(recipe.id) }, { headers, changeHeaders });

test("the admin sees who deleted what and when, and how many days are left", async () => {
  const { headers } = await adminWithSecondStep();
  const { account, headers: theirs } = await signInAs("contributor");
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id, entered_by: account.id, title: unique("Deleted soup") });
  const older = await createRecipe();
  const oldest = await createRecipe();
  await putInTrash(older, account, 12);
  await putInTrash(oldest, account, 29);
  await submitForm(`/recipes/${recipe.id}`, "Delete recipe", {}, { headers: theirs });

  const line = await lineOf(recipe, headers);
  expect(line).toContain(person.name);
  expect(line).toContain(`Deleted by ${account.display_name}`);
  expect(line).toContain(new Date().toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" }));
  expect(line).toContain("30 days left");
  expect(await lineOf(older, headers)).toContain("18 days left");
  expect(await lineOf(oldest, headers)).toContain("1 day left");
});

test("the admin finds the trash from the contents, and nobody else is told of it", async () => {
  const { headers } = await adminWithSecondStep();
  expect(await read("/", headers)).toContain(`href="${TRASH}"`);

  for (const who of ["visitor", "member", "contributor", "admin with only a password"] as const) {
    const theirs = await headersOf(who);
    expect(await read("/", theirs), who).not.toContain(TRASH);
    const page = await request(TRASH, { headers: theirs });
    expect(page.status, who).toBe(404);
    expect(await page.text(), who).not.toContain("Trash");
  }
});

test("a restored recipe is back with its comments, ratings and favorites as they were", async () => {
  const { headers } = await adminWithSecondStep();
  const { account, headers: theirs } = await signInAs("contributor");
  const recipe = await createRecipe({ entered_by: account.id });
  const comment = await insert("comments", { recipe_id: recipe.id, account_id: account.id, text: unique("Sample comment") });
  await db.query("UPDATE comments SET edited_at = now() WHERE id = $1", [comment.id]);
  await db.query("INSERT INTO ratings (account_id, recipe_id, stars) VALUES ($1, $2, 4)", [account.id, recipe.id]);
  await db.query("INSERT INTO favorites (account_id, recipe_id) VALUES ($1, $2)", [account.id, recipe.id]);
  await submitForm(`/recipes/${recipe.id}`, "Delete recipe", {}, { headers: theirs });

  const answer = await restore(recipe, headers);

  expect(answer.status).toBe(200);
  const html = await answer.text();
  expect(html).toContain("is restored.");
  expect(html).toContain(`href="/recipes/${recipe.id}"`);
  expect(await lineOf(recipe, headers)).toBeUndefined();
  const page = await read(`/recipes/${recipe.id}`, theirs);
  expect(page).toContain(comment.text);
  expect(page).toContain("</time>, edited");
  expect(page).toContain("You gave this recipe 4 stars.");
  expect(page).toContain("This is one of your favorites.");
  // Whoever entered it can delete it again.
  expect(page).toContain("Delete recipe");
  expect(await read("/", {})).toContain(`>${recipe.title}<`);
});

test("a restored draft is still a draft", async () => {
  const { headers } = await adminWithSecondStep();
  const { account } = await signInAs("contributor");
  const draft = await createRecipe({ status: "draft" });
  await putInTrash(draft, account);
  expect(await lineOf(draft, headers)).toContain("(draft)");

  await restore(draft, headers);

  expect((await request(`/recipes/${draft.id}`)).status).toBe(404);
  expect(await read(`/recipes/${draft.id}`, headers)).toContain(`${draft.title} (draft)`);
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)("a %s cannot restore a recipe", async (who) => {
  const { headers } = await adminWithSecondStep();
  const recipe = await createRecipe();
  const { account } = await signInAs("contributor");
  await putInTrash(recipe, account);

  expect((await restore(recipe, headers, await headersOf(who))).status).toBe(404);
  expect(await lineOf(recipe, headers)).toBeDefined();
});

test("a contributor cannot restore even what they entered and deleted", async () => {
  const { headers } = await adminWithSecondStep();
  const { account, headers: theirs } = await signInAs("contributor");
  const recipe = await createRecipe({ entered_by: account.id });
  await putInTrash(recipe, account);

  expect((await restore(recipe, headers, theirs)).status).toBe(404);
  expect((await request(`/recipes/${recipe.id}`, { headers: theirs })).status).toBe(404);
});

test("what is not in the trash, or has been there for 30 days, cannot be restored", async () => {
  const { account, headers } = await adminWithSecondStep();
  const waiting = await createRecipe();
  await putInTrash(waiting, account);
  const expired = await createRecipe();
  await putInTrash(expired, account, 30);

  expect(await lineOf(expired, headers)).toBeUndefined();
  for (const id of [expired.id, (await createRecipe()).id, 999_999_999, "99999999999", "abc", ""]) {
    const sent = await submitForm(TRASH, "Restore", { recipeId: String(id) }, { headers });
    expect(sent.status, String(id)).toBe(200);
    expect(await sent.text(), String(id)).toContain("That recipe is no longer in the trash.");
  }
  expect((await request(`/recipes/${expired.id}`)).status).toBe(404);
});

test("a restored recipe still has its earlier versions, and one of them can be restored too", async () => {
  const { account, headers } = await adminWithSecondStep();
  const recipe = await createRecipe();
  const earlier = unique("Earlier");
  await addEarlierVersion(recipe, earlier);
  await putInTrash(recipe, account);
  await restore(recipe, headers);

  expect(await read(`/recipes/${recipe.id}/versions`, headers)).toContain(`href="/recipes/${recipe.id}/versions/1"`);
  await submitForm(`/recipes/${recipe.id}/versions/1`, "Restore this version", {}, { headers });

  expect(await read(`/recipes/${recipe.id}`, {})).toContain(`>${earlier}</h1>`);
});
