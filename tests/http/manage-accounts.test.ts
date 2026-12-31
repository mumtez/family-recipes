import { expect, test } from "vitest";
import { createAccount, headersOf, sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { adminWithSecondStep, codeFor, givePassword, setUpSecondStep } from "../support/second-step.ts";

const accountPage = (id: number) => `/admin/accounts/${id}`;

const signIn = (email: string, password = testPassword) => submitForm("/sign-in", "Sign in", { email, password });

/** Whether these headers still belong to someone signed in. */
const isSignedIn = async (headers: Record<string, string>) =>
  (await (await request("/recipes/1", { headers })).text()).includes("Sign out");

test("changing a role takes effect, and ends that account's sessions at once", async () => {
  const admin = await adminWithSecondStep();
  const member = await signInAs("member");
  const bystander = await signInAs("member");

  const response = await submitForm(
    accountPage(member.account.id),
    "Change role",
    { role: "admin" },
    { headers: admin.headers },
  );

  expect(await response.text()).toContain("Admin");
  expect(await isSignedIn(member.headers)).toBe(false);
  expect(await isSignedIn(bystander.headers)).toBe(true);
  expect(await isSignedIn(admin.headers)).toBe(true);
  const password = { Cookie: sessionCookie(await signIn(member.account.email)) };
  expect((await request("/admin/accounts", { headers: password })).status).toBe(404);
  const { headers } = await setUpSecondStep(password);
  expect((await request("/admin/accounts", { headers })).status).toBe(200);
});

test("disabling an account ends its sessions at once, and enabling does not bring them back", async () => {
  const admin = await adminWithSecondStep();
  const member = await signInAs("member");
  const page = accountPage(member.account.id);

  await submitForm(page, "Disable account", {}, { headers: admin.headers });
  expect(await isSignedIn(member.headers)).toBe(false);
  expect(sessionCookie(await signIn(member.account.email))).toBe("");

  await submitForm(page, "Enable account", {}, { headers: admin.headers });
  expect(await isSignedIn(member.headers)).toBe(false);
  expect(sessionCookie(await signIn(member.account.email))).not.toBe("");
});

test("a disabled account gets the same answer as a wrong password", async () => {
  const admin = await adminWithSecondStep();
  const [disabled, other] = [await createAccount(), await createAccount()];
  await submitForm(accountPage(disabled.id), "Disable account", {}, { headers: admin.headers });

  const refused = await signIn(disabled.email);
  const wrong = await signIn(other.email, "not the right passphrase");

  expect(refused.status).toBe(wrong.status);
  expect(alertIn(await refused.text())).toBe("That email and password do not match.");
  expect(alertIn(await wrong.text())).toBe("That email and password do not match.");
});

test("a role that does not exist is refused", async () => {
  const admin = await adminWithSecondStep();
  const member = await signInAs("member");

  const response = await submitForm(
    accountPage(member.account.id),
    "Change role",
    { role: "owner" },
    { headers: admin.headers },
  );

  expect(alertIn(await response.text())).toBe("Choose a role.");
  expect(await isSignedIn(member.headers)).toBe(true);
});

test("choosing the role an account already has changes nothing", async () => {
  const admin = await adminWithSecondStep();
  const member = await signInAs("member");

  await submitForm(accountPage(member.account.id), "Change role", { role: "member" }, { headers: admin.headers });

  expect(await isSignedIn(member.headers)).toBe(true);
});

test("an admin who gives up the role is signed out", async () => {
  const admin = await adminWithSecondStep();

  const response = await submitForm(
    accountPage(admin.account.id),
    "Change role",
    { role: "contributor" },
    { headers: admin.headers },
  );

  expect(response.headers.get("Location")).toBe("/sign-in");
  expect(await isSignedIn(admin.headers)).toBe(false);
  // Only an admin has a second step, so a contributor is not asked for a code.
  expect(sessionCookie(await signIn(admin.account.email))).not.toBe("");
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)("a %s cannot open or change an account", async (role) => {
  const admin = await adminWithSecondStep();
  const target = await signInAs("member");
  const headers = await headersOf(role);
  const page = accountPage(target.account.id);

  const opened = await request(page, { headers });
  expect(opened.status).toBe(404);
  expect(await opened.text()).not.toContain(target.account.email);

  for (const [button, fields] of [
    ["Change role", { role: "admin" }],
    ["Disable account", {}],
    ["Create reset link", {}],
  ] as const) {
    const sent = await submitForm(page, button, fields, { headers: admin.headers, changeHeaders: headers });
    expect(sent.status, button).toBe(404);
    expect(await sent.text(), button).not.toContain("/reset-password#");
  }
  expect(await isSignedIn(target.headers)).toBe(true);
});

test("an account that does not exist is not found", async () => {
  const { headers } = await adminWithSecondStep();

  for (const id of ["999999999", "99999999999", "abc"]) {
    expect((await request(`/admin/accounts/${id}`, { headers })).status, id).toBe(404);
  }
});

test.each([
  ["is disabled", "Disable account", {}],
  ["gets another role", "Change role", { role: "member" }],
] as const)("an admin who %s between the password and the code does not get in", async (_name, button, fields) => {
  const admin = await adminWithSecondStep();
  const { account, secret } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);
  const code = await codeFor(secret, 1);

  const response = await submitForm("/sign-in/code", "Sign in", { code }, {
    headers,
    beforeSending: () => submitForm(accountPage(account.id), button, fields, { headers: admin.headers }),
  });

  expect(sessionCookie(response)).toBe("");
  expect(response.headers.get("Location")).toBe("/sign-in");
});

test("a disabled account is refused even where a session or half-finished sign-in is left", async () => {
  const { account, headers } = await adminWithSecondStep();
  const { headers: pending } = await givePassword(account.email);

  // The site itself ends both, so only a direct change can leave them.
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [account.id]);

  expect(await isSignedIn(headers)).toBe(false);
  expect((await request("/sign-in/code", { headers: pending })).headers.get("Location")).toBe("/sign-in");
});
