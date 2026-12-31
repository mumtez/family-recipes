import { expect, test } from "vitest";
import { sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { openForm, sendForm, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { linkIn } from "../support/links.ts";
import { adminWithSecondStep, codeFor, givePassword, pendingCookie, startSetUp } from "../support/second-step.ts";
import { runTool } from "../support/tools.ts";

type Headers = Record<string, string>;

/** Someone else holds the account for a moment, so that what is sent meanwhile happens right after, in order. */
async function inThisOrder<Answer>(accountId: number, ...sends: (() => Promise<Answer>)[]): Promise<Answer[]> {
  const holder = await db.connect();
  try {
    await holder.query("BEGIN");
    const { rows } = await holder.query("SELECT pg_backend_pid() AS id FROM accounts WHERE id = $1 FOR UPDATE", [accountId]);
    const answers: Promise<Answer>[] = [];
    for (const send of sends) {
      answers.push(send());
      await expect.poll(() => waitingFor(rows[0].id), { timeout: 10_000 }).toBe(answers.length);
    }
    await holder.query("COMMIT");
    return await Promise.all(answers);
  } finally {
    // Closing it lets the others go on if a check above failed.
    holder.release(true);
  }
}

/**
 * How many connections wait for this one, also behind each other. Changing any account's role or
 * access waits for every admin, and other tests do that at the same time, so those do not count.
 */
async function waitingFor(id: number): Promise<number> {
  const { rows } = await db.query(
    `WITH RECURSIVE waiting (id) AS (
       SELECT $1::integer
       UNION SELECT pid FROM pg_stat_activity JOIN waiting ON waiting.id = ANY (pg_blocking_pids(pid))
     ) SELECT count(*)::integer AS count FROM waiting JOIN pg_stat_activity ON pid = id
       WHERE id <> $1 AND query NOT LIKE '%role = ''admin''%'`,
    [id],
  );
  return rows[0].count;
}

/** Everything about a reset except pressing the button. */
async function resetForm(accountId: number, admin: Headers) {
  const make = await openForm(`/admin/accounts/${accountId}`, "Create reset link", { headers: admin });
  const token = new URL(linkIn(await (await sendForm(make)).text())).hash.slice(1);
  const form = await openForm("/reset-password", "Change my password");
  return () => sendForm(form, { token, password: "another made-up passphrase", passwordAgain: "another made-up passphrase" });
}

const isSignedIn = async (headers: Headers) => (await (await request("/recipes/1", { headers })).text()).includes("Sign out");

test("a sign-in with the old password that is under way during a reset does not get in", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const reset = await resetForm(account.id, admin.headers);
  const signIn = await openForm("/sign-in", "Sign in");

  const [changed, signedIn] = await inThisOrder(account.id, reset, () =>
    sendForm(signIn, { email: account.email, password: testPassword }),
  );

  expect(changed?.headers.get("Location")).toBe("/sign-in?password=changed");
  expect(await isSignedIn({ Cookie: sessionCookie(signedIn as Response) })).toBe(false);
  expect(await signedIn?.text()).toContain("That email and password do not match.");
});

test("an admin's old password that is checked during a reset does not lead to the second step", async () => {
  const { account, headers } = await adminWithSecondStep();
  const reset = await resetForm(account.id, headers);
  const signIn = await openForm("/sign-in", "Sign in");

  const [, answer] = await inThisOrder(account.id, reset, () =>
    sendForm(signIn, { email: account.email, password: testPassword }),
  );

  const page = await request("/sign-in/code", { headers: { Cookie: pendingCookie(answer as Response) } });
  expect(page.headers.get("Location")).toBe("/sign-in");
});

test("an admin's code that is checked during a reset does not get in", async () => {
  const { account, headers, secret } = await adminWithSecondStep();
  const reset = await resetForm(account.id, headers);
  const pending = await givePassword(account.email);
  const code = await openForm("/sign-in/code", "Sign in", { headers: pending.headers });
  const next = await codeFor(secret, 1);

  const [, answer] = await inThisOrder(account.id, reset, () => sendForm(code, { code: next }));

  expect(await isSignedIn({ Cookie: sessionCookie(answer as Response) })).toBe(false);
  expect(answer?.headers.get("Location")).toBe("/sign-in");
});

test("setting up the second step with the old password during a reset does not get in", async () => {
  const other = await adminWithSecondStep();
  const { account, headers } = await signInAs("admin");
  const reset = await resetForm(account.id, other.headers);
  const secret = await startSetUp(headers);
  const finish = await openForm("/second-step", "Finish", { headers });
  const code = await codeFor(secret);

  const [, answer] = await inThisOrder(account.id, reset, () => sendForm(finish, { code }));

  expect(answer?.status).toBe(404);
  expect(await isSignedIn({ Cookie: sessionCookie(answer as Response) })).toBe(false);
  // Nor is the second step left on, with an app of whoever had the old password.
  const signIn = await submitForm("/sign-in", "Sign in", { email: account.email, password: "another made-up passphrase" });
  expect(signIn.headers.get("Location")).toBe("/second-step");
});

test("a code checked while the second step is switched off on the server does not get in", async () => {
  const { account, secret } = await adminWithSecondStep();
  const pending = await givePassword(account.email);
  const form = await openForm("/sign-in/code", "Sign in", { headers: pending.headers });
  const next = await codeFor(secret, 1);

  const [switchedOff, answer] = await inThisOrder<unknown>(
    account.id,
    () => runTool("node db/switch-off-second-step.ts", [["Email: ", account.email]]),
    () => sendForm(form, { code: next }),
  );

  expect(switchedOff).toMatchObject({ exitCode: 0 });
  expect(await isSignedIn({ Cookie: sessionCookie(answer as Response) })).toBe(false);
});
