// Prints a password reset link, for an admin who is locked out. Run it by hand, in a terminal:
//   docker compose run --rm create-reset-link
import { createInterface } from "node:readline/promises";
import { createResetLink } from "#lib/links.ts";
import { findSignInAccount } from "#lib/queries/accounts.ts";
import { email as emailField } from "#lib/validation/fields.ts";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (process.argv.length > 2) stop("This command takes no arguments. It asks for what it needs.");
if (!process.stdin.isTTY) stop("Run this command in a terminal.");
if (!process.env.APP_ORIGIN) stop("APP_ORIGIN is not set.");

const terminal = createInterface({ input: process.stdin, output: process.stdout });
terminal.on("close", () => stop("\nStopped. No link was made."));
const email = emailField.safeParse(await terminal.question("Email: "));
if (!email.success) stop(email.error.issues[0]?.message ?? "Enter an email address.");

const account = await findSignInAccount(email.data);
const link = account && (await createResetLink(account.id));
if (!link) stop("No account that is in use has that email.");
console.log(`Open this link to choose a new password. It works once, for 1 hour:\n${link}`);
process.exit(0);
