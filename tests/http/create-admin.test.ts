import { spawn } from "node:child_process";
import { expect, test } from "vitest";
import { createAccount, sessionCookie } from "../support/accounts.ts";
import { db, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";

const newEmail = () => `${unique("admin").replace(" ", "-")}@example.com`;

/**
 * Runs the command in the tools image, in a real terminal made by `script`.
 * Each entry is something to wait for and, for a question, what to type then.
 */
function createAdmin(steps: [text: string, answer?: string][], args = "") {
  const child = spawn("docker", [
    ...["run", "--rm", "-i", "--label", process.env.TEST_LABEL ?? "", "--network", process.env.TEST_NETWORK ?? ""],
    ...["-e", `DATABASE_URL=${process.env.TEST_APP_DATABASE_URL}`],
    process.env.TEST_TOOLS_IMAGE ?? "",
    ...["script", "-qec", `node db/create-admin.ts ${args}`, "/dev/null"],
  ]);
  const waiting = [...steps];
  let screen = "";
  let seen = 0;
  const onOutput = (data: Buffer) => {
    screen += data.toString();
    for (let next = waiting[0]; next; next = waiting[0]) {
      const [text, answer] = next;
      const found = screen.indexOf(text, seen);
      if (found === -1) return;
      seen = found + text.length;
      waiting.shift();
      if (answer !== undefined) child.stdin.write(`${answer}\r`);
    }
  };
  child.stdout.on("data", onOutput);
  child.stderr.on("data", onOutput);
  const timer = setTimeout(() => child.kill(), 20_000);
  return new Promise<{ exitCode: number | null; screen: string }>((resolve) => {
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, screen });
    });
  });
}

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
