import { cookies } from "next/headers";
import type { ProvenPassword } from "#lib/queries/accounts.ts";
import { createPendingSignIn, deletePendingSignIn, findPendingSignIn } from "#lib/queries/pending-sign-ins.ts";
import { cookieAttributes } from "#lib/session.ts";
import { hashOf, newToken } from "#lib/tokens.ts";

const NAME = "__Host-sign-in";
const MINUTES = 10;

/**
 * Remembers that this browser gave the right password and still owes a code. It gives no access.
 * Returns false when that password is no longer the right one.
 */
export async function startPendingSignIn(proof: ProvenPassword): Promise<boolean> {
  const token = newToken();
  if (!(await createPendingSignIn(hashOf(token), proof, MINUTES))) return false;
  (await cookies()).set(NAME, token, { ...cookieAttributes, maxAge: MINUTES * 60 });
  return true;
}

/** The account this browser gave the password for, if that was a short time ago. */
export async function pendingSignIn(): Promise<ProvenPassword | undefined> {
  const token = (await cookies()).get(NAME)?.value;
  return token ? findPendingSignIn(hashOf(token)) : undefined;
}

/** Ends it. Returns false when another request already has, and then nobody may be signed in. */
export async function endPendingSignIn(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(NAME)?.value;
  if (!token) return false;
  jar.set(NAME, "", { ...cookieAttributes, maxAge: 0 });
  return deletePendingSignIn(hashOf(token));
}
