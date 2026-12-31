import { query, transaction } from "#lib/db.ts";
import { holdAccount } from "#lib/queries/accounts.ts";

/** Returns false, and adds nothing, when the account was disabled or its password changed a moment ago. */
export async function createPendingSignIn(
  tokenHash: string,
  { accountId, passwordHash }: { accountId: number; passwordHash: string },
  minutes: number,
): Promise<boolean> {
  await query("DELETE FROM pending_sign_ins WHERE expires_at <= now()");
  return transaction(async (query) => {
    if (!(await holdAccount(query, accountId, passwordHash))) return false;
    await query(
      `INSERT INTO pending_sign_ins (token_hash, account_id, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [tokenHash, accountId, minutes],
    );
    return true;
  });
}

/** With the password hash it was started with: a change of password ends it. */
export async function findPendingSignIn(
  tokenHash: string,
): Promise<{ accountId: number; passwordHash: string } | undefined> {
  const [row] = await query<{ accountId: number; passwordHash: string }>(
    `SELECT account_id AS "accountId", password_hash AS "passwordHash"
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
