import { cookies } from "next/headers";
import { cache } from "react";
import type { Viewer } from "#lib/permissions.ts";
import { createSession, deleteSession, findSessionViewer, type Proof } from "#lib/queries/sessions.ts";
import { hashOf, newToken } from "#lib/tokens.ts";

const NAME = "__Host-session";
const DAYS = 30;
// Browsers refuse to set or remove a __Host- cookie without Secure and this path.
export const cookieAttributes = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

/** Who is asking, or undefined for a visitor. Looked up once per request. */
export const currentViewer = cache(async (): Promise<Viewer | undefined> => {
  const token = (await cookies()).get(NAME)?.value;
  return token ? findSessionViewer(hashOf(token)) : undefined;
});

/** The stored name of this browser's session, for records that belong to it. */
export async function currentSessionHash(): Promise<string | undefined> {
  const token = (await cookies()).get(NAME)?.value;
  return token ? hashOf(token) : undefined;
}

/**
 * Signs this browser in. Call it only once everything an account must prove is proven, and say
 * so when that included the second step: an admin's powers stay closed otherwise.
 * Returns false when what was proven stopped being true in the meantime, as after a password reset.
 */
export async function startSession(proof: Proof): Promise<boolean> {
  await endSession();
  const token = newToken();
  if (!(await createSession(hashOf(token), proof, DAYS))) return false;
  (await cookies()).set(NAME, token, { ...cookieAttributes, maxAge: DAYS * 24 * 60 * 60 });
  return true;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(NAME)?.value;
  if (!token) return;
  await deleteSession(hashOf(token));
  jar.set(NAME, "", { ...cookieAttributes, maxAge: 0 });
}
