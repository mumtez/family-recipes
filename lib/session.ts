import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Viewer } from "#lib/permissions.ts";
import { createSession, deleteSession, findSessionViewer } from "#lib/queries/sessions.ts";

const NAME = "__Host-session";
const DAYS = 30;
// Browsers refuse to set or remove a __Host- cookie without Secure and this path.
const attributes = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/** Who is asking, or undefined for a visitor. Looked up once per request. */
export const currentViewer = cache(async (): Promise<Viewer | undefined> => {
  const token = (await cookies()).get(NAME)?.value;
  return token ? findSessionViewer(hashOf(token)) : undefined;
});

/** Signs this browser in. Call it only once everything an account must prove is proven. */
export async function startSession(accountId: number) {
  await endSession();
  const token = randomBytes(32).toString("base64url");
  await createSession(hashOf(token), accountId, DAYS);
  (await cookies()).set(NAME, token, { ...attributes, maxAge: DAYS * 24 * 60 * 60 });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(NAME)?.value;
  if (!token) return;
  await deleteSession(hashOf(token));
  jar.set(NAME, "", { ...attributes, maxAge: 0 });
}
