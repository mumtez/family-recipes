import { query } from "#lib/db.ts";

export async function createPendingSignIn(tokenHash: string, accountId: number, minutes: number) {
  await query("DELETE FROM pending_sign_ins WHERE expires_at <= now()");
  await query(
    // FOR SHARE for the same reason as in createSession.
    `INSERT INTO pending_sign_ins (token_hash, account_id, expires_at)
     SELECT $1, id, now() + make_interval(mins => $3) FROM accounts WHERE id = $2 AND NOT disabled FOR SHARE`,
    [tokenHash, accountId, minutes],
  );
}

export async function findPendingSignIn(tokenHash: string): Promise<{ accountId: number } | undefined> {
  const [row] = await query<{ accountId: number }>(
    `SELECT account_id AS "accountId"
       FROM pending_sign_ins JOIN accounts ON accounts.id = account_id
      WHERE token_hash = $1 AND expires_at > now() AND NOT disabled`,
    [tokenHash],
  );
  return row;
}

/** Returns false when it is gone already, so one password check starts at most one session. */
export async function deletePendingSignIn(tokenHash: string): Promise<boolean> {
  const gone = await query("DELETE FROM pending_sign_ins WHERE token_hash = $1 RETURNING token_hash", [tokenHash]);
  return gone.length === 1;
}
