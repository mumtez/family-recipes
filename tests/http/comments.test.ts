import { expect, test } from "vitest";
import { createAccount, headersOf, signInAs } from "../support/accounts.ts";
import { createRecipe, insert, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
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

/** What the page shows as comments, as the browser would display it. */
async function commentsOn(recipeId: number, headers: Record<string, string>) {
  const html = await read(recipeId, headers);
  const section = /<section aria-labelledby="comments".*?<\/section>/s.exec(html)?.[0] ?? "";
  return [...section.matchAll(/<p[^>]*dir="auto"[^>]*>(.*?)<\/p>/gs)].map(([, text]) => text);
}

const typedIn = (html: string) => /<textarea[^>]*id="new-comment"[^>]*>(.*?)<\/textarea>/s.exec(html)?.[1];

test("a comment can have 1,000 characters, counted the way people count them", async () => {
  const { headers } = await signInAs("member");
  // Each of these is one character to a reader, and up to eleven to a computer.
  for (const character of ["a", "👨‍👩‍👧‍👦", "👍🏽", "بّ"]) {
    const recipe = await createRecipe();
    const add = (text: string) => submitForm(recipePage(recipe.id), "Add comment", { text }, { headers });

    const refused = await (await add(character.repeat(1001))).text();
    expect(alertIn(refused), character).toBe("Use at most 1,000 characters.");
    expect(typedIn(refused), character).toBe(character.repeat(1001));
    expect(await commentsOn(recipe.id, headers), character).toEqual([]);

    await add(`  ${character.repeat(1000)}\n`);
    expect(await commentsOn(recipe.id, headers), character).toEqual([character.repeat(1000)]);
  }
});

test("one character with endless marks on it is too long", async () => {
  const { headers } = await signInAs("member");
  const recipe = await createRecipe();

  const answer = await submitForm(recipePage(recipe.id), "Add comment", { text: `a${"\u0301".repeat(50_000)}` }, { headers });

  expect(alertIn(await answer.text())).toBe("Use at most 1,000 characters.");
});

test.each([
  ["nothing", ""],
  ["only spaces and line breaks", " \r\n \n "],
  ["only a null character", "\0"],
  ["only characters that cannot be seen", "\u200b\u200f\u2060"],
])("a comment with %s is refused", async (_name, text) => {
  const { headers } = await signInAs("member");
  const recipe = await createRecipe();

  const answer = await submitForm(recipePage(recipe.id), "Add comment", { text }, { headers });

  expect(answer.status).toBe(200);
  expect(alertIn(await answer.text())).toBe("Write something first.");
  expect(await commentsOn(recipe.id, headers)).toEqual([]);
});

test("a comment keeps its line breaks, loses null characters and is shown as plain text", async () => {
  const { headers } = await signInAs("member");
  const recipe = await createRecipe();

  // Browsers send line breaks as \r\n.
  await submitForm(recipePage(recipe.id), "Add comment", { text: "One\0\r\n\r\n<b onclick=alert(1)>Two</b>" }, { headers });

  expect(await commentsOn(recipe.id, headers)).toEqual(["One\n\n&lt;b onclick=alert(1)&gt;Two&lt;/b&gt;"]);
});

test("a member comments on a draft, but not on a recipe that does not exist", async () => {
  const { headers } = await signInAs("member");
  const [recipe, draft] = [await createRecipe(), await createRecipe({ status: "draft" })];
  const send = (recipeId: string) =>
    submitForm(recipePage(recipe.id), "Add comment", { recipeId, text: "Sample comment" }, { headers });

  expect((await send(String(draft.id))).status).toBe(200);
  expect(await commentsOn(draft.id, headers)).toEqual(["Sample comment"]);
  for (const id of ["999999999", "99999999999", "abc", ""]) expect((await send(id)).status, id).toBe(404);
});

test.each(["visitor", "admin with only a password"] as const)("a %s cannot add a comment", async (who) => {
  const member = await signInAs("member");
  const recipe = await createRecipe();

  const sent = await submitForm(
    recipePage(recipe.id),
    "Add comment",
    { text: "Sample comment" },
    { headers: member.headers, changeHeaders: await headersOf(who) },
  );

  // Their page has only the invitation. In a browser with scripts the open form says what to do.
  expect(await sent.text()).toContain("to read and write comments.");
  expect(await commentsOn(recipe.id, member.headers)).toEqual([]);
});
