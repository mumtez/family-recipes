import { query } from "#lib/db.ts";
import type { Viewer } from "#lib/permissions.ts";

export async function createSession(tokenHash: string, accountId: number, days: number) {
  await query("DELETE FROM sessions WHERE expires_at <= now()");
  await query(
    `INSERT INTO sessions (token_hash, account_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [tokenHash, accountId, days],
  );
}

export async function findSessionViewer(tokenHash: string): Promise<Viewer | undefined> {
  const [viewer] = await query<Viewer>(
    `SELECT accounts.id, display_name AS "displayName", role
       FROM sessions
       JOIN accounts ON accounts.id = sessions.account_id
      WHERE token_hash = $1 AND expires_at > now()`,
    [tokenHash],
  );
  return viewer;
}

export async function deleteSession(tokenHash: string) {
  await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}
