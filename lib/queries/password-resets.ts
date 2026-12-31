import { query, transaction } from "#lib/db.ts";

/**
 * Replaces any earlier link for the same account.
 * Returns false, and adds nothing, when there is no such account or it is disabled.
 */
export async function createPasswordReset(tokenHash: string, accountId: number, minutes: number): Promise<boolean> {
  const added = await query(
    // FOR SHARE waits for a change that is disabling the account, which would miss this link.
    `INSERT INTO password_resets (token_hash, account_id, expires_at)
     SELECT $1, id, now() + make_interval(mins => $3) FROM accounts WHERE id = $2 AND NOT disabled FOR SHARE
     ON CONFLICT (account_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
     RETURNING account_id`,
    [tokenHash, accountId, minutes],
  );
  return added.length === 1;
}

const working = `password_resets JOIN accounts ON accounts.id = account_id
  WHERE token_hash = $1 AND expires_at > now() AND NOT disabled`;

/** The email of the account a reset link is for, while the link still works. */
export async function findResetEmail(tokenHash: string): Promise<string | undefined> {
  const [reset] = await query<{ email: string }>(`SELECT email FROM ${working}`, [tokenHash]);
  return reset?.email;
}

/**
 * Uses up a reset link, and ends the account's sessions and half-finished sign-ins. A second step
 * stays on. Returns false if the link no longer works.
 */
export function acceptPasswordReset(tokenHash: string, passwordHash: string): Promise<boolean> {
  return transaction(async (query) => {
    // The account first, as in changeAccount, so that the two cannot wait for each other for ever.
    const [account] = await query<{ id: number }>(`SELECT accounts.id FROM ${working} FOR UPDATE OF accounts`, [
      tokenHash,
    ]);
    if (!account) return false;
    // While this waited, another request may have used the link or replaced it.
    const used = await query("DELETE FROM password_resets WHERE token_hash = $1 RETURNING account_id", [tokenHash]);
    if (used.length === 0) return false;

    await query("UPDATE accounts SET password_hash = $2 WHERE id = $1", [account.id, passwordHash]);
    await query("DELETE FROM sessions WHERE account_id = $1", [account.id]);
    await query("DELETE FROM pending_sign_ins WHERE account_id = $1", [account.id]);
    return true;
  });
}
