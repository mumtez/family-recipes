import { expect, test } from "vitest";
import { createAccount, headersOf, signInAs } from "../support/accounts.ts";
import { createRecipe, db, insert, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const read = async (recipeId: number, headers: Headers) =>
  (await request(`/recipes/${recipeId}`, { headers })).text();

async function createComment(authorId: number, recipeId?: number) {
  return insert("comments", {
    recipe_id: recipeId ?? (await createRecipe()).id,
    account_id: authorId,
    text: unique("Sample comment"),
  });
}

/** Someone signed in, with a comment of their own whose page has the forms to edit and delete it. */
async function commenter() {
  const { account, headers } = await signInAs("member");
  return { account, headers, own: await createComment(account.id) };
}

test("an author edits a comment, which is then marked as edited", async () => {
  const { headers, own } = await commenter();
  expect(await read(own.recipe_id, headers)).not.toContain("edited");

  const answer = await submitForm(`/recipes/${own.recipe_id}`, "Save comment", { text: "Better words" }, { headers });

  expect(answer.status).toBe(200);
  const html = await read(own.recipe_id, headers);
  expect(html).toContain(">Better words</p>");
  expect(html).not.toContain(own.text);
  expect(html).toContain("</time>, edited");
});

test("saving a comment without a change does not mark it as edited", async () => {
  const { headers, own } = await commenter();

  await submitForm(`/recipes/${own.recipe_id}`, "Save comment", { text: own.text }, { headers });

  expect(await read(own.recipe_id, headers)).not.toContain("edited");
});

test("an edit is checked like a new comment, and what was typed is kept", async () => {
  const { headers, own } = await commenter();
  const send = async (text: string) =>
    (await submitForm(`/recipes/${own.recipe_id}`, "Save comment", { text }, { headers })).text();

  const long = "b".repeat(1001);
  const tooLong = await send(long);
  expect(alertIn(tooLong)).toBe("Use at most 1,000 characters.");
  expect(tooLong).toContain(`>${long}</textarea>`);
  expect(alertIn(await send("\0 "))).toBe("Write something first.");
  expect(await read(own.recipe_id, headers)).toContain(`>${own.text}</p>`);
});

test("an author deletes a comment", async () => {
  const { headers, own } = await commenter();

  const answer = await submitForm(`/recipes/${own.recipe_id}`, "Delete comment", {}, { headers });

  expect(answer.status).toBe(200);
  expect(await answer.text()).toContain("The comment is deleted.");
  expect(await read(own.recipe_id, headers)).not.toContain(own.text);
});

test("the admin deletes someone else's comment, but cannot edit it", async () => {
  const admin = await adminWithSecondStep();
  const own = await createComment(admin.account.id);
  const other = await createComment((await createAccount()).id);
  const page = await read(other.recipe_id, admin.headers);
  expect(page).toContain("Delete comment");
  expect(page).not.toContain("Save comment");

  const edited = await submitForm(
    `/recipes/${own.recipe_id}`,
    "Save comment",
    { commentId: String(other.id), text: "Changed by the admin" },
    { headers: admin.headers },
  );
  expect(edited.status).toBe(404);
  expect(await read(other.recipe_id, admin.headers)).toContain(other.text);

  await submitForm(`/recipes/${other.recipe_id}`, "Delete comment", {}, { headers: admin.headers });
  expect(await read(other.recipe_id, admin.headers)).not.toContain(other.text);
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)("a %s cannot edit or delete someone else's comment", async (who) => {
  const { headers, own } = await commenter();
  const theirs = await headersOf(who);

  const page = await read(own.recipe_id, theirs);
  expect(page).not.toContain("Save comment");
  expect(page).not.toContain("Delete comment");

  for (const [button, fields] of [["Save comment", { text: "Changed" }], ["Delete comment", {}]] as const) {
    const sent = await submitForm(`/recipes/${own.recipe_id}`, button, fields, { headers, changeHeaders: theirs });
    const isVisitor = who === "visitor" || who === "admin with only a password";
    expect(sent.status, button).toBe(isVisitor ? 200 : 404);
    // A visitor is only invited to sign in.
    if (isVisitor) expect(await sent.text(), button).not.toContain(own.text);
  }
  const html = await read(own.recipe_id, headers);
  expect(html).toContain(`>${own.text}</p>`);
  expect(html).not.toContain("</time>, edited");
});

test("a comment that is someone else's gets the same answer as one that does not exist", async () => {
  const { headers, own } = await commenter();
  const other = await createComment((await createAccount()).id);

  for (const button of ["Save comment", "Delete comment"]) {
    for (const commentId of [String(other.id), "999999999", "99999999999", "abc", ""]) {
      const sent = await submitForm(
        `/recipes/${own.recipe_id}`,
        button,
        { commentId, text: "Changed" },
        { headers },
      );
      expect(sent.status, `${button} ${commentId}`).toBe(404);
      expect(await sent.text()).toContain("There is nothing at this address.");
    }
  }
});

test("the comments of a disabled account stay", async () => {
  const { headers } = await signInAs("member");
  const author = await createAccount();
  const comment = await createComment(author.id);

  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [author.id]);

  const html = await read(comment.recipe_id, headers);
  expect(html).toContain(comment.text);
  expect(html).toContain(author.display_name);
});

test("a recipe that is deleted takes its comments with it", async () => {
  const comment = await createComment((await createAccount()).id);

  // No page removes a recipe for good, and one that is gone has no page to look at.
  await db.query("DELETE FROM recipes WHERE id = $1", [comment.recipe_id]);

  expect((await db.query("SELECT FROM comments WHERE id = $1", [comment.id])).rowCount).toBe(0);
});

test("a burst of family chat fits, and then the author is asked to wait, but nobody else is", async () => {
  const { account, headers, own } = await commenter();
  const other = await signInAs("member");
  const page = `/recipes/${own.recipe_id}`;
  const add = async (text: string, as = headers) =>
    (await submitForm(page, "Add comment", { text }, { headers: as })).text();

  // A refused comment does not count.
  for (let time = 0; time < 5; time++) await add(" ");
  for (let time = 1; time <= 29; time++) expect(alertIn(await add(`Message ${time}`))).toBeUndefined();
  // Editing counts too, or it would be a way around the limit.
  await submitForm(page, "Save comment", { text: "Edited" }, { headers });

  const slowed = await add("One too many");
  expect(alertIn(slowed)).toBe("That is a lot of comments at once. Wait 10 minutes, then try again.");
  expect(slowed).toContain(">One too many</textarea>");
  expect(slowed).not.toContain(">One too many</p>");
  const edit = await (await submitForm(page, "Save comment", { text: "Edited again" }, { headers })).text();
  expect(alertIn(edit)).toContain("Wait 10 minutes");
  expect(edit).toContain(">Edited again</textarea>");
  expect(alertIn(await add("From someone else", other.headers))).toBeUndefined();

  await db.query("UPDATE rate_limits SET ends_at = now() WHERE key = $1", [`comments of ${account.id}`]);
  expect(await add("After the wait")).toContain(">After the wait</p>");
});
