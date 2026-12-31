import { query, transaction } from "#lib/db.ts";
import type { Viewer } from "#lib/permissions.ts";
import { holdAccount } from "#lib/queries/accounts.ts";
import { hasSecondStep } from "#lib/queries/second-steps.ts";

/** What someone proved to sign in. `passwordHash` is the stored one that their password matched. */
export type Proof = { accountId: number; passwordHash: string; provedSecondStep?: boolean };

/** Returns false, and starts nothing, when the account was disabled or its password changed a moment ago. */
export async function createSession(
  tokenHash: string,
  { accountId, passwordHash, provedSecondStep = false }: Proof,
  days: number,
): Promise<boolean> {
  await query("DELETE FROM sessions WHERE expires_at <= now()");
  return transaction(async (query) => {
    if (!(await holdAccount(query, accountId, passwordHash))) return false;
    // It can have been switched off on the server since the code was checked.
    if (provedSecondStep && !(await hasSecondStep(query, accountId))) return false;
    await query(
      `INSERT INTO sessions (token_hash, account_id, proved_second_step, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
      [tokenHash, accountId, provedSecondStep, days],
    );
    return true;
  });
}

export async function findSessionViewer(tokenHash: string): Promise<Viewer | undefined> {
  const [viewer] = await query<Viewer>(
    `SELECT accounts.id, display_name AS "displayName", role, proved_second_step AS "provedSecondStep"
       FROM sessions
       JOIN accounts ON accounts.id = sessions.account_id
      WHERE token_hash = $1 AND expires_at > now() AND NOT disabled`,
    [tokenHash],
  );
  return viewer;
}

export async function deleteSession(tokenHash: string) {
  await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}
