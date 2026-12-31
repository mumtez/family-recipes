import { expect, test } from "vitest";
import { createAccount, headersOf, sessionCookie, testPassword } from "../support/accounts.ts";
import { db, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { baseUrl, request } from "../support/http.ts";
import { alertIn, linkIn, noLongerWorks, acceptInvite } from "../support/links.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

const newEmail = () => `${unique("invited").replace(" ", "-")}@example.com`;

const invite = async (
  headers: Record<string, string>,
  { email = newEmail(), displayName = unique("Invited"), role = "member" } = {},
  changeHeaders: Record<string, string> = {},
) => submitForm("/admin/accounts", "Create invite link", { email, displayName, role }, { headers, changeHeaders });

const move = (email: string, minutes: number) =>
  db.query("UPDATE invites SET expires_at = expires_at - make_interval(mins => $1) WHERE email = $2", [minutes, email]);

test.each(["member", "contributor"] as const)("an invited %s chooses a password and is in", async (role) => {
  const admin = await adminWithSecondStep();
  const email = newEmail();
  const displayName = unique("Invited");

  const created = await invite(admin.headers, { email: email.toUpperCase(), displayName, role });
  const link = linkIn(await created.text());
  // After "#", because browsers never send that part: it stays out of server logs and Referer.
  expect(link).toMatch(new RegExp(`^${baseUrl}/invite#[\\w-]{43}$`));

  const accepted = await acceptInvite(link);

  expect(accepted.status).toBe(303);
  expect(accepted.headers.get("Location")).toBe("/");
  const home = await (await request("/recipes/1", { headers: { Cookie: sessionCookie(accepted) } })).text();
  expect(home).toContain(displayName);
  const signedIn = await submitForm("/sign-in", "Sign in", { email, password: testPassword });
  expect(sessionCookie(signedIn)).not.toBe("");
  const accounts = await (await request("/admin/accounts", { headers: admin.headers })).text();
  expect(accounts).toMatch(new RegExp(`${displayName}.*?${role}`, "is"));
});

test("an invite link works once", async () => {
  const { headers } = await adminWithSecondStep();
  const link = linkIn(await (await invite(headers)).text());

  // Sent together, so that a check and a later change cannot both pass.
  const responses = await Promise.all([acceptInvite(link), acceptInvite(link), acceptInvite(link)]);

  expect(responses.filter((response) => sessionCookie(response) !== "")).toHaveLength(1);
  const again = await acceptInvite(link);
  expect(sessionCookie(again)).toBe("");
  expect(alertIn(await again.text())).toBe(noLongerWorks);
});

test("an invite link works for 7 days", async () => {
  const { headers } = await adminWithSecondStep();
  const [early, late] = [newEmail(), newEmail()];
  const earlyLink = linkIn(await (await invite(headers, { email: early })).text());
  const lateLink = linkIn(await (await invite(headers, { email: late })).text());

  await move(early, 7 * 24 * 60 - 1);
  await move(late, 7 * 24 * 60);

  expect(sessionCookie(await acceptInvite(earlyLink))).not.toBe("");
  const refused = await acceptInvite(lateLink);
  expect(sessionCookie(refused)).toBe("");
  expect(alertIn(await refused.text())).toBe(noLongerWorks);
});

test("a poor password is refused and the invite still works", async () => {
  const { headers } = await adminWithSecondStep();
  const email = newEmail();
  const link = linkIn(await (await invite(headers, { email })).text());

  const problem = async (password: string, passwordAgain = password) =>
    alertIn(await (await acceptInvite(link, password, passwordAgain)).text());

  expect(await problem("elevenchars")).toBe("Use at least 12 characters.");
  expect(await problem("password1234")).toBe("That password is too common. Choose another.");
  expect(await problem(email)).toBe("That password is too easy to guess. Choose another.");
  expect(await problem(testPassword, `${testPassword}!`)).toBe("The passwords are not the same.");
  expect(sessionCookie(await acceptInvite(link))).not.toBe("");
});

test("a new invite for the same email replaces the one before", async () => {
  const { headers } = await adminWithSecondStep();
  const email = newEmail();
  const first = linkIn(await (await invite(headers, { email, role: "contributor" })).text());
  const second = linkIn(await (await invite(headers, { email, role: "member" })).text());

  expect(sessionCookie(await acceptInvite(first))).toBe("");
  expect(sessionCookie(await acceptInvite(second))).not.toBe("");
});

test("an invite is refused for an email with an account, a bad email, no name or another role", async () => {
  const { headers } = await adminWithSecondStep();
  const { email } = await createAccount();
  const answer = async (values: Parameters<typeof invite>[1]) => {
    const html = await (await invite(headers, values)).text();
    expect(html).not.toContain("/invite#");
    return alertIn(html);
  };

  expect(await answer({ email })).toBe("That email already has an account.");
  expect(await answer({ email: "not an email" })).toBe("Enter an email address, like name@example.com.");
  expect(await answer({ displayName: " " })).toBe("Enter a name.");
  expect(await answer({ role: "admin" })).toBe("Choose what they can do.");
});

test("an invite says so when its email got an account in the meantime", async () => {
  const { headers } = await adminWithSecondStep();
  const email = newEmail();
  const link = linkIn(await (await invite(headers, { email })).text());
  await db.query("INSERT INTO accounts (email, display_name, password_hash, role) VALUES ($1, 'Test', 'none', 'member')", [
    email,
  ]);

  for (const attempt of ["first", "second"]) {
    const refused = await acceptInvite(link);
    expect(sessionCookie(refused), attempt).toBe("");
    expect(alertIn(await refused.text()), attempt).toBe(
      "This email already has an account. Sign in with it, or ask the admin for a reset link.",
    );
  }
});

test("a mistake keeps what the admin typed", async () => {
  const { headers } = await adminWithSecondStep();

  const html = await (await invite(headers, { email: "typed", displayName: "Typed name", role: "contributor" })).text();

  expect(html).toMatch(/<input[^>]*value="typed"/);
  expect(html).toMatch(/<input[^>]*value="Typed name"/);
  expect(html).toMatch(/<option[^>]*value="contributor"[^>]*selected=""/);
});

test("the link itself is nowhere in the database, only its hash", async () => {
  const { headers } = await adminWithSecondStep();
  const email = newEmail();
  const token = linkIn(await (await invite(headers, { email })).text()).split("#")[1] ?? "";

  // Nothing on the site can show how a link is stored, so this one looks.
  const { rows } = await db.query("SELECT * FROM invites WHERE email = $1", [email]);

  expect(rows).toHaveLength(1);
  expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(rows)).not.toContain(token);
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)("a %s cannot open the accounts or invite anyone", async (role) => {
  const admin = await adminWithSecondStep();
  const headers = await headersOf(role);
  const email = newEmail();

  const page = await request("/admin/accounts", { headers });
  expect(page.status).toBe(404);
  expect(await page.text()).not.toContain(admin.account.email);
  expect(await (await request("/recipes/1", { headers })).text()).not.toContain("/admin");

  const sent = await invite(admin.headers, { email }, headers);
  expect(sent.status).toBe(404);
  expect(await sent.text()).not.toContain("/invite#");
  const { rows } = await db.query("SELECT 1 FROM invites WHERE email = $1", [email]);
  expect(rows).toEqual([]);
});

test("the admin finds the accounts from the contents", async () => {
  const { headers } = await adminWithSecondStep();

  expect(await (await request("/", { headers })).text()).toContain('href="/admin/accounts"');
});
