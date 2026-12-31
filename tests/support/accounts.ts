import { hashPassword } from "#lib/passwords.ts";
import type { Role } from "#lib/permissions.ts";
import { insert, unique } from "./data.ts";
import { submitForm } from "./forms.ts";

export const testPassword = "made-up test passphrase";
const testPasswordHash = hashPassword(testPassword);

/** An account that can sign in with `testPassword`. */
export async function createAccount(role: Role = "member", table = "accounts") {
  return insert(table, {
    email: `${unique(role).replace(" ", "-")}@example.com`,
    display_name: unique(`Test ${role}`),
    password_hash: await testPasswordHash,
    role,
  });
}

/** The session cookie a response sets, ready to send back as a Cookie header. */
export function sessionCookie(response: Response): string {
  const cookie = response.headers.getSetCookie().find((line) => line.startsWith("__Host-session="));
  return cookie?.split(";")[0] ?? "";
}

/** Signs in a new account through the sign-in page. Send `headers` with its later requests. */
export async function signInAs(role: Role) {
  const account = await createAccount(role);
  const response = await submitForm("/sign-in", "Sign in", { email: account.email, password: testPassword });
  const cookie = sessionCookie(response);
  if (!cookie) throw new Error(`Could not sign in as ${role}`);
  return { account, headers: { Cookie: cookie } };
}

export type NotAdmin = "visitor" | "member" | "contributor" | "admin with only a password";

/** What someone sends who has none of an admin's powers. */
export async function headersOf(who: NotAdmin): Promise<Record<string, string>> {
  if (who === "visitor") return { Cookie: "" };
  return (await signInAs(who === "admin with only a password" ? "admin" : who)).headers;
}
