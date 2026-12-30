// Creates an admin account. Run it by hand, in a terminal:
//   docker compose run --rm create-admin
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import type { ZodType } from "zod";
import { hashPassword } from "#lib/passwords.ts";
import { createAccount } from "#lib/queries/accounts.ts";
import { email as emailField } from "#lib/validation/fields.ts";
import { displayName as displayNameField, newPassword } from "#lib/validation/new-account.ts";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

// A password given here would stay in the shell's history.
if (process.argv.length > 2) stop("This command takes no arguments. It asks for what it needs.");
if (!process.stdin.isTTY) stop("Run this command in a terminal.");

// The terminal shows only what passes through here, so typing can be kept off the screen.
let isHidden = false;
const screen = new Writable({
  write(chunk, _encoding, done) {
    if (!isHidden) process.stdout.write(chunk);
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output: screen, terminal: true, historySize: 0 });
terminal.on("close", () => stop("\nStopped. No account was created."));

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  isHidden = true;
  const answer = await terminal.question("");
  isHidden = false;
  process.stdout.write("\n");
  return answer;
}

async function askUntilValid(field: ZodType<string>, askOnce: () => Promise<string>): Promise<string> {
  for (;;) {
    const result = field.safeParse(await askOnce());
    if (result.success) return result.data;
    console.log(result.error.issues[0]?.message);
  }
}

const email = await askUntilValid(emailField, () => terminal.question("Email: "));
const displayName = await askUntilValid(displayNameField, () =>
  terminal.question("Name shown on the site: "),
);

console.log("Choose a password of at least 12 characters. It will not show as you type.");
let password: string;
for (;;) {
  password = await askUntilValid(newPassword(email), () => askHidden("Password: "));
  if ((await askHidden("Password again: ")) === password) break;
  console.log("The passwords are not the same. Try again.");
}

const passwordHash = await hashPassword(password);
if (!(await createAccount({ email, displayName, passwordHash, role: "admin" }))) {
  stop("That email already has an account. Nothing was changed.");
}
console.log("The admin account is ready. Sign in on the site.");
process.exit(0);
