// Switches off the second step of an admin who lost both the phone and the recovery codes.
// Run it by hand, in a terminal:
//   docker compose run --rm switch-off-second-step
import { createInterface } from "node:readline/promises";
import { removeSecondStep } from "#lib/queries/second-steps.ts";
import { email as emailField } from "#lib/validation/fields.ts";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (process.argv.length > 2) stop("This command takes no arguments. It asks for what it needs.");
if (!process.stdin.isTTY) stop("Run this command in a terminal.");

const terminal = createInterface({ input: process.stdin, output: process.stdout });
terminal.on("close", () => stop("\nStopped. Nothing was changed."));

const email = emailField.safeParse(await terminal.question("Email: "));
if (!email.success || !(await removeSecondStep(email.data))) {
  stop("No account with that email has a second step. Nothing was changed.");
}
console.log("The second step is off. Sign in with the password now and set it up again.");
process.exit(0);
