import { expect, test } from "vitest";
import { createAccount, sessionCookie } from "../support/accounts.ts";
import { db, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { runTool, type Step } from "../support/tools.ts";

const newEmail = () => `${unique("admin").replace(" ", "-")}@example.com`;

const createAdmin = (steps: Step[], args = "") => runTool(`node db/create-admin.ts ${args}`, steps);

test("the command makes an admin who can sign in, and never shows the password", async () => {
  const email = newEmail();
  const name = unique("Sample admin");
  const password = "sample passphrase é for the admin";

  const { exitCode, screen } = await createAdmin([
    ["Email: ", email],
    ["Name shown on the site: ", name],
    ["Password: ", password],
    ["Password again: ", password],
  ]);

  expect(screen).toContain("The admin account is ready.");
  expect(exitCode).toBe(0);
  expect(screen).toContain(email);
  expect(screen).not.toContain("passphrase");

  const response = await submitForm("/sign-in", "Sign in", { email, password });
  const html = await (await request("/recipes/1", { headers: { Cookie: sessionCookie(response) } })).text();
  expect(html).toContain(name);
  // Nothing on the site can show how a password is stored, so this one looks.
  const { rows } = await db.query("SELECT password_hash FROM accounts WHERE email = $1", [email]);
  expect(rows[0].password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
});

test("the command refuses short, common and guessable passwords and asks again", async () => {
  const email = newEmail();
  const good = "sample words nobody guesses";

  const { exitCode, screen } = await createAdmin([
    ["Email: ", "not an email"],
    ["Enter an email address"],
    ["Email: ", email],
    ["Name shown on the site: ", "Sample"],
    ["Password: ", "elevenchars"],
    ["Use at least 12 characters."],
    ["Password: ", "x".repeat(129)],
    ["Use at most 128 characters."],
    ["Password: ", "Password1234"],
    ["That password is too common."],
    ["Password: ", "Our Family's Recipes"],
    ["That password is too easy to guess."],
    ["Password: ", email.toUpperCase()],
    ["That password is too easy to guess."],
    ["Password: ", good],
    ["Password again: ", `${good}!`],
    ["The passwords are not the same."],
    ["Password: ", good],
    ["Password again: ", good],
  ]);

  expect(screen).toContain("The admin account is ready.");
  expect(exitCode).toBe(0);
});

test("the command refuses an email that already has an account", async () => {
  const { email } = await createAccount();

  const { exitCode, screen } = await createAdmin([
    ["Email: ", email],
    ["Name shown on the site: ", "Sample"],
    ["Password: ", "sample words nobody guesses"],
    ["Password again: ", "sample words nobody guesses"],
  ]);

  expect(screen).toContain("That email already has an account.");
  expect(exitCode).toBe(1);
});

test("the command does not accept a password as an argument", async () => {
  const { exitCode, screen } = await createAdmin([], "a-password-on-the-command-line");

  expect(screen).toContain("takes no arguments");
  expect(screen).not.toContain("a-password-on-the-command-line");
  expect(exitCode).toBe(1);
});
