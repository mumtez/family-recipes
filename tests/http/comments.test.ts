import { expect, test } from "vitest";
import { createAccount, headersOf, signInAs } from "../support/accounts.ts";
import { createRecipe, insert, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

const recipePage = (id: number) => `/recipes/${id}`;
const read = async (id: number, headers: Record<string, string>) =>
  (await request(recipePage(id), { headers })).text();

test.each(["member", "contributor", "admin"] as const)("a %s writes a comment, and others read it with the name and date", async (role) => {
  const { account, headers } = role === "admin" ? await adminWithSecondStep() : await signInAs(role);
  const reader = await signInAs("member");
  const recipe = await createRecipe();
  const text = unique("Sample comment");

  const answer = await submitForm(recipePage(recipe.id), "Add comment", { text }, { headers });

  expect(answer.status).toBe(200);
  expect(await answer.text()).toContain(text);
  const html = await read(recipe.id, reader.headers);
  expect(html).toContain(text);
  expect(html).toContain(account.display_name);
  expect(html).toMatch(/<time dateTime="\d{4}-\d\d-\d\dT[^"]*">\w+ \d{1,2}, \d{4}<\/time>/i);
});

test("comments are listed oldest first", async () => {
  const { headers } = await signInAs("member");
  const recipe = await createRecipe();
  const texts = [unique("First"), unique("Second"), unique("Third")];

  for (const text of texts) await submitForm(recipePage(recipe.id), "Add comment", { text }, { headers });

  const html = await read(recipe.id, headers);
  const places = texts.map((text) => html.indexOf(text));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

test.each(["visitor", "admin with only a password"] as const)("a %s is not told of any comment, name or count", async (who) => {
  const headers = await headersOf(who);
  const author = await createAccount();
  const [quiet, busy] = [await createRecipe(), await createRecipe()];
  const text = unique("Private comment");
  await insert("comments", { recipe_id: busy.id, account_id: author.id, text });

  // The whole response, so also the data that React is sent with the page.
  const html = await read(busy.id, headers);

  expect(html).toContain("to read and write comments.");
  expect(html).not.toContain(text);
  expect(html).not.toContain(author.display_name);
  expect(html).not.toContain("Add comment");
  // A recipe without comments gets the same words, so the answer does not even say that there are some.
  const invitation = (page: string) => /<section aria-labelledby="comments">.*?<\/section>/s.exec(page)?.[0];
  expect(invitation(html)).toBeDefined();
  expect(invitation(html)).toBe(invitation(await read(quiet.id, headers)));
});
