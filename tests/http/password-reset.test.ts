import { expect, test } from "vitest";
import { sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { baseUrl, request } from "../support/http.ts";
import { acceptReset, alertIn, linkIn, noLongerWorks } from "../support/links.ts";
import { adminWithSecondStep, answerTo, codeFor, giveCode, givePassword } from "../support/second-step.ts";
import { runTool } from "../support/tools.ts";

const newPassword = "another made-up passphrase";
const changed = "/sign-in?password=changed";

const signIn = async (email: string, password: string) =>
  sessionCookie(await submitForm("/sign-in", "Sign in", { email, password })) !== "";

const isSignedIn = async (headers: Record<string, string>) =>
  (await (await request("/recipes/1", { headers })).text()).includes("Sign out");

async function resetLink(accountId: number, headers: Record<string, string>) {
  return linkIn(await (await submitForm(`/admin/accounts/${accountId}`, "Create reset link", {}, { headers })).text());
}

const move = (accountId: number, minutes: number) =>
  db.query("UPDATE password_resets SET expires_at = expires_at - make_interval(mins => $1) WHERE account_id = $2", [
    minutes,
    accountId,
  ]);

test("a reset link changes the password and ends the account's sessions", async () => {
  const admin = await adminWithSecondStep();
  const { account, headers } = await signInAs("member");
  const link = await resetLink(account.id, admin.headers);
  expect(link).toMatch(new RegExp(`^${baseUrl}/reset-password#[\\w-]{43}$`));
  expect(await isSignedIn(headers)).toBe(true);

  const response = await acceptReset(link, newPassword);

  expect(response.headers.get("Location")).toBe(changed);
  expect(await (await request(changed)).text()).toContain("Your password is changed.");
  // It proves only the link. Signing in is a step of its own, with whatever else that needs.
  expect(sessionCookie(response)).toBe("");
  expect(await isSignedIn(headers)).toBe(false);
  expect(await signIn(account.email, testPassword)).toBe(false);
  expect(await signIn(account.email, newPassword)).toBe(true);
});

test("a reset link works once", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const link = await resetLink(account.id, admin.headers);

  const answers = await Promise.all(
    ["first", "second", "third"].map((word) => acceptReset(link, `${word} made-up passphrase`)),
  );

  expect(answers.filter((answer) => answer.headers.get("Location") === changed)).toHaveLength(1);
  expect(alertIn(await (await acceptReset(link, newPassword)).text())).toBe(noLongerWorks);
});

test("a reset link works for 1 hour", async () => {
  const admin = await adminWithSecondStep();
  const [early, late] = [await signInAs("member"), await signInAs("member")];
  const earlyLink = await resetLink(early.account.id, admin.headers);
  const lateLink = await resetLink(late.account.id, admin.headers);

  await move(early.account.id, 59);
  await move(late.account.id, 60);

  expect((await acceptReset(earlyLink, newPassword)).headers.get("Location")).toBe(changed);
  expect(alertIn(await (await acceptReset(lateLink, newPassword)).text())).toBe(noLongerWorks);
  expect(await signIn(late.account.email, testPassword)).toBe(true);
});

test("a poor password is refused and the reset link still works", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const link = await resetLink(account.id, admin.headers);

  expect(alertIn(await (await acceptReset(link, "elevenchars")).text())).toBe("Use at least 12 characters.");
  expect((await acceptReset(link, newPassword)).headers.get("Location")).toBe(changed);
});

test("a new reset link replaces the one before", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const first = await resetLink(account.id, admin.headers);
  const second = await resetLink(account.id, admin.headers);

  expect(alertIn(await (await acceptReset(first, newPassword)).text())).toBe(noLongerWorks);
  expect((await acceptReset(second, newPassword)).headers.get("Location")).toBe(changed);
});

test("disabling an account ends its reset link for good", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const link = await resetLink(account.id, admin.headers);
  const press = (button: string) => submitForm(`/admin/accounts/${account.id}`, button, {}, { headers: admin.headers });

  const disabled = await (await press("Disable account")).text();
  expect(disabled).not.toContain("Create reset link");
  expect(alertIn(await (await acceptReset(link, newPassword)).text())).toBe(noLongerWorks);
  await press("Enable account");
  expect(alertIn(await (await acceptReset(link, newPassword)).text())).toBe(noLongerWorks);
});

test("an invite link does not work as a reset link", async () => {
  const admin = await adminWithSecondStep();
  const invite = linkIn(
    await (
      await submitForm(
        "/admin/accounts",
        "Create invite link",
        { email: `mixed-${admin.account.id}@example.com`, displayName: "Mixed", role: "member" },
        { headers: admin.headers },
      )
    ).text(),
  );

  const response = await acceptReset(invite.replace("/invite", "/reset-password"), newPassword);

  expect(alertIn(await response.text())).toBe(noLongerWorks);
});

test("the reset link itself is nowhere in the database, only its hash", async () => {
  const admin = await adminWithSecondStep();
  const token = (await resetLink(admin.account.id, admin.headers)).split("#")[1] ?? "";

  const { rows } = await db.query("SELECT * FROM password_resets WHERE account_id = $1", [admin.account.id]);

  expect(rows).toHaveLength(1);
  expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(rows)).not.toContain(token);
});

test("a command on the server makes a reset link for an admin who is locked out", async () => {
  const { account } = await adminWithSecondStep();

  const { exitCode, screen } = await runTool("node db/create-reset-link.ts", [["Email: ", account.email]]);

  expect(exitCode).toBe(0);
  const link = /http\S+\/reset-password#[\w-]{43}/.exec(screen)?.[0] ?? "no link found";
  expect((await acceptReset(link, newPassword)).headers.get("Location")).toBe(changed);
  expect((await submitForm("/sign-in", "Sign in", { email: account.email, password: newPassword })).status).toBe(303);
});

test("the command makes no link for an email without an account or a disabled one", async () => {
  const { account } = await signInAs("member");
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [account.id]);

  for (const email of [`nobody-${account.email}`, account.email]) {
    const { exitCode, screen } = await runTool("node db/create-reset-link.ts", [["Email: ", email]]);
    expect(exitCode).toBe(1);
    expect(screen).toContain("No account that is in use has that email.");
    expect(screen).not.toContain("reset-password#");
  }
});

test("an admin is not signed in by a reset, not even in a browser that was", async () => {
  const { account, headers } = await adminWithSecondStep();
  const link = await resetLink(account.id, headers);
  const { pathname, hash } = new URL(link);

  const response = await submitForm(
    pathname,
    "Change my password",
    { token: hash.slice(1), password: newPassword, passwordAgain: newPassword },
    { headers },
  );

  expect(response.headers.get("Location")).toBe(changed);
  expect(sessionCookie(response)).toBe("__Host-session=");
  expect(await isSignedIn(headers)).toBe(false);
});

test("no reset link is made for an account that was disabled a moment ago", async () => {
  const admin = await adminWithSecondStep();
  const { account } = await signInAs("member");
  const page = `/admin/accounts/${account.id}`;
  // The page is opened first, as if another admin disabled the account while it was open.
  const html = await submitForm(page, "Create reset link", {}, {
    headers: admin.headers,
    beforeSending: () => db.query("UPDATE accounts SET disabled = true WHERE id = $1", [account.id]),
  });

  expect(await html.text()).not.toContain("/reset-password#");
  const { rows } = await db.query("SELECT 1 FROM password_resets WHERE account_id = $1", [account.id]);
  expect(rows).toEqual([]);
});

test("a reset leaves the second step on, and ends a sign-in that still owes a code", async () => {
  const admin = await adminWithSecondStep();
  const { account, secret } = await adminWithSecondStep();
  const { headers: pending } = await givePassword(account.email);
  const link = await resetLink(account.id, admin.headers);

  await acceptReset(link, newPassword);

  expect((await request("/sign-in/code", { headers: pending })).headers.get("Location")).toBe("/sign-in");
  const response = await submitForm("/sign-in", "Sign in", { email: account.email, password: newPassword });
  expect(response.headers.get("Location")).toBe("/sign-in/code");
  expect(sessionCookie(response)).toBe("");
  const cookie = response.headers.getSetCookie().find((line) => line.startsWith("__Host-sign-in="))?.split(";")[0] ?? "";
  expect(await answerTo(await giveCode(await codeFor(secret, 1), { Cookie: cookie }))).toBe("in");
});
