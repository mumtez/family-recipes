import { expect, test } from "vitest";
import { createAccount, sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";

const signIn = (email: string, password = testPassword, headers: Record<string, string> = {}) =>
  submitForm("/sign-in", "Sign in", { email, password }, { headers });

/** The signed-in name shows beside the sign-out button. */
const page = async (headers: Record<string, string> = {}) =>
  (await request("/recipes/1", { headers })).text();

test.each(["member", "contributor", "admin"] as const)("a %s signs in and sees their name", async (role) => {
  const account = await createAccount(role);

  const response = await signIn(account.email);

  expect(response.status).toBe(303);
  // An admin has a second step to set up first.
  expect(response.headers.get("Location")).toBe(role === "admin" ? "/second-step" : "/");
  const html = await page({ Cookie: sessionCookie(response) });
  expect(html).toContain(account.display_name);
  expect(html).toContain("Sign out");
  expect(await page()).not.toContain(account.display_name);
});

test("the email works in capitals and with spaces around it", async () => {
  const account = await createAccount();

  expect((await signIn(` ${account.email.toUpperCase()} `)).status).toBe(303);
});

test("the session cookie is HttpOnly, Secure and SameSite, and holds nothing readable", async () => {
  const account = await createAccount();

  const [cookie = ""] = (await signIn(account.email)).headers.getSetCookie();

  expect(cookie).toMatch(/^__Host-session=[\w-]{43};/);
  expect(cookie).toMatch(/; HttpOnly/i);
  expect(cookie).toMatch(/; Secure/i);
  expect(cookie).toMatch(/; SameSite=lax/i);
  expect(cookie).toMatch(/; Path=\/(;|$)/i);
  expect(cookie).not.toMatch(/Domain/i);
});

test("a wrong password and an unknown email get the same answer", async () => {
  const account = await createAccount();
  const answer = async (email: string) => {
    const response = await signIn(email, "not the right passphrase");
    expect(response.headers.getSetCookie()).toEqual([]);
    const html = await response.text();
    return { status: response.status, alert: /<p[^>]*role="alert"[^>]*>(.*?)<\/p>/.exec(html)?.[1] };
  };

  const wrongPassword = await answer(account.email);

  expect(wrongPassword).toEqual({ status: 200, alert: "That email and password do not match." });
  expect(await answer(`nobody-${account.email}`)).toEqual(wrongPassword);
  expect(await answer("not an email")).toEqual(wrongPassword);
});

test("an unknown email takes as long to refuse as a wrong password", async () => {
  const account = await createAccount();
  const unknown: number[] = [];
  const known: number[] = [];
  // In turn, so that whatever else the computer is doing slows both alike.
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const [email, times] of [[`nobody-${account.email}`, unknown], [account.email, known]] as const) {
      const start = performance.now();
      expect((await signIn(email, "not the right passphrase")).status).toBe(200);
      times.push(performance.now() - start);
    }
  }

  // Hashing takes most of the time, so skipping it would be far below this.
  expect(Math.min(...unknown)).toBeGreaterThan(Math.min(...known) * 0.6);
});

test("the email stays in the form after a mistake, and the password does not", async () => {
  const html = await (await signIn("typed@example.com", "typed wrong passphrase")).text();

  expect(html).toMatch(/<input[^>]*value="typed@example.com"/);
  expect(html).not.toContain("typed wrong passphrase");
});

test("signing out ends the session on the server, not only in the browser", async () => {
  const { account, headers } = await signInAs("member");

  const response = await submitForm("/recipes/1", "Sign out", {}, { headers });

  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toBe("/");
  // Browsers ignore a change to a __Host- cookie unless it is Secure.
  expect(response.headers.getSetCookie()[0]).toMatch(/^__Host-session=;.*Secure/i);
  expect(await page(headers)).not.toContain(account.display_name);
});

test("signing in again ends the session that browser had before", async () => {
  const { account, headers } = await signInAs("member");
  const other = await createAccount();

  // The sign-in page sends signed-in people home, so an old open tab is the way to do this.
  const response = await submitForm(
    "/sign-in",
    "Sign in",
    { email: other.email, password: testPassword },
    { changeHeaders: headers },
  );

  expect(sessionCookie(response)).not.toBe("");
  expect(await page(headers)).not.toContain(account.display_name);
});

test("a session ends after 30 days", async () => {
  const { account, headers } = await signInAs("member");
  const move = (days: number) =>
    db.query("UPDATE sessions SET expires_at = expires_at - make_interval(days => $1) WHERE account_id = $2", [
      days,
      account.id,
    ]);

  await move(29);
  expect(await page(headers)).toContain(account.display_name);
  await move(1);
  expect(await page(headers)).not.toContain(account.display_name);
});

test("a made-up session cookie is ignored", async () => {
  expect(await page({ Cookie: "__Host-session=made-up" })).toContain('href="/sign-in"');
});

test("someone already signed in is sent home from the sign-in page", async () => {
  const { headers } = await signInAs("member");

  const response = await request("/sign-in", { headers });

  expect(response.status).toBe(307);
  expect(response.headers.get("Location")).toBe("/");
});

test("there is no sign-up page", async () => {
  for (const path of ["/sign-up", "/signup", "/register", "/join"]) {
    expect((await request(path)).status, path).toBe(404);
  }
  expect(await (await request("/sign-in")).text()).not.toMatch(/sign up|register|create an account/i);
});
