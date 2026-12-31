import { query } from "#lib/db.ts";

export async function createPendingSignIn(tokenHash: string, accountId: number, minutes: number) {
  await query("DELETE FROM pending_sign_ins WHERE expires_at <= now()");
  await query(
    `INSERT INTO pending_sign_ins (token_hash, account_id, expires_at)
     VALUES ($1, $2, now() + make_interval(mins => $3))`,
    [tokenHash, accountId, minutes],
  );
}

export async function findPendingSignIn(tokenHash: string): Promise<{ accountId: number } | undefined> {
  const [row] = await query<{ accountId: number }>(
    'SELECT account_id AS "accountId" FROM pending_sign_ins WHERE token_hash = $1 AND expires_at > now()',
    [tokenHash],
  );
  return row;
}

/** Returns false when it is gone already, so one password check starts at most one session. */
export async function deletePendingSignIn(tokenHash: string): Promise<boolean> {
  const gone = await query("DELETE FROM pending_sign_ins WHERE token_hash = $1 RETURNING token_hash", [tokenHash]);
  return gone.length === 1;
}
