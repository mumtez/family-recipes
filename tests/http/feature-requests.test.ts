import { expect, test } from "vitest";
import { createAccount, signInAs } from "../support/accounts.ts";
import { db, insert, unique } from "../support/data.ts";
import { openForm, sendForm, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const send = (text: string, headers: Headers) => submitForm("/request-a-feature", "Send request", { text }, { headers });
const read = async (headers: Headers) => (await request("/admin/feature-requests", { headers })).text();
const sentBy = async (accountId: number) =>
  (await db.query<{ text: string }>("SELECT text FROM feature_requests WHERE account_id = $1 ORDER BY id", [accountId])).rows;

test("the admin reads what people asked for, newest first, with their names", async () => {
  const { account, headers } = await signInAs("member");
  const [first, second] = [unique("أريد طابعة"), unique("<b>Bold</b> & print")];

  for (const text of [first, second]) {
    const answer = await send(text, headers);
    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain("Your request is sent.");
  }

  const html = await read((await adminWithSecondStep()).headers);
  expect(html).toContain(account.display_name);
  expect(html).toContain(first);
  expect(html).toContain(second.replace("<b>Bold</b> &", "&lt;b&gt;Bold&lt;/b&gt; &amp;"));
  expect(html.indexOf("&lt;b&gt;Bold")).toBeLessThan(html.indexOf(first));
});

test("a request that is refused keeps what was typed and is not stored", async () => {
  const { account, headers } = await signInAs("member");
  const long = "b".repeat(1001);

  const tooLong = await (await send(long, headers)).text();
  expect(alertIn(tooLong)).toBe("Use at most 1,000 characters.");
  expect(tooLong).toContain(`>${long}</textarea>`);
  expect(alertIn(await (await send("\0 ", headers)).text())).toBe("Write something first.");

  const form = await openForm("/request-a-feature", "Send request", { headers });
  const signedOut = await sendForm(form, { text: "Still here" }, { Cookie: "" });
  expect(await signedOut.text()).not.toContain("Your request is sent.");
  expect(await sentBy(account.id)).toEqual([]);
});

test("nobody can send more than ten in an hour", async () => {
  const { account, headers } = await signInAs("member");
  for (let sent = 0; sent < 10; sent++) await send(`Request ${sent}`, headers);

  const html = await (await send("One more", headers)).text();

  expect(alertIn(html)).toContain("Wait an hour");
  expect(html).toContain(">One more</textarea>");
  expect(await sentBy(account.id)).toHaveLength(10);
});

test("the admin marks a request as done, opens it again and deletes it", async () => {
  const { headers } = await adminWithSecondStep();
  const author = await createAccount("member");
  const { id } = await insert("feature_requests", { account_id: author.id, text: unique("Sample request") });
  const isDone = async () =>
    (await db.query<{ done: boolean }>("SELECT done_at IS NOT NULL AS done FROM feature_requests WHERE id = $1", [id])).rows[0]?.done;
  const mark = (state: string) =>
    submitForm("/admin/feature-requests", "Mark as done", { requestId: String(id), isDone: state }, { headers });

  expect(await (await mark("yes")).text()).toContain("The request is marked as done.");
  expect(await isDone()).toBe(true);
  await mark("yes");
  expect(await isDone()).toBe(true);
  // So that there is another one to open the form of.
  await insert("feature_requests", { account_id: author.id, text: unique("Another request") });
  await mark("no");
  expect(await isDone()).toBe(false);

  const open = await openForm("/admin/feature-requests", "Mark as done", { headers });
  await submitForm("/admin/feature-requests", "Delete request", { requestId: String(id) }, { headers });
  expect(await isDone()).toBeUndefined();
  expect(alertIn(await (await sendForm(open, { requestId: String(id) })).text())).toBe("That request was deleted.");
});

test("requests stay, with the name, when the account is disabled", async () => {
  const author = await createAccount("member");
  const { text } = await insert("feature_requests", { account_id: author.id, text: unique("Sample request") });
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [author.id]);

  const html = await read((await adminWithSecondStep()).headers);

  expect(html).toContain(text);
  expect(html).toContain(author.display_name);
});
