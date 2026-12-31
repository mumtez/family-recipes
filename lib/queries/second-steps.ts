import { query, transaction, type Query } from "#lib/db.ts";
import { holdAccount } from "#lib/queries/accounts.ts";

/** Keeps the first secret a browser asks for, so asking twice does not undo what was scanned. */
export async function saveSetUpSecret(sessionHash: string, sealedSecret: string) {
  await query("UPDATE sessions SET set_up_secret = $2 WHERE token_hash = $1 AND set_up_secret IS NULL", [
    sessionHash,
    sealedSecret,
  ]);
}

/** The secret a browser is setting up, and the password hash its session was started with. */
export async function findSetUp(sessionHash: string): Promise<{ secret: string; passwordHash: string } | undefined> {
  const [row] = await query<{ secret: string; passwordHash: string }>(
    // A change of password ends the session, so the one stored now is the one that was given.
    `SELECT set_up_secret AS secret, password_hash AS "passwordHash"
       FROM sessions JOIN accounts ON accounts.id = account_id
      WHERE token_hash = $1 AND set_up_secret IS NOT NULL`,
    [sessionHash],
  );
  return row;
}

type SecondStep = { secret: string; lastTimeStep: number; recoveryCodesLeft: number };

export async function findSecondStep(accountId: number): Promise<SecondStep | undefined> {
  const [row] = await query<SecondStep>(
    `SELECT secret, last_time_step AS "lastTimeStep", cardinality(recovery_code_hashes) AS "recoveryCodesLeft"
       FROM second_steps WHERE account_id = $1`,
    [accountId],
  );
  return row;
}

export async function hasSecondStep(query: Query, accountId: number): Promise<boolean> {
  return (await query("SELECT FROM second_steps WHERE account_id = $1", [accountId])).length === 1;
}

/**
 * Switches the second step on and ends every session of the account, since each gave only a
 * password. Returns false, and changes nothing, when it is on already or the password has changed.
 */
export function createSecondStep(
  { accountId, passwordHash }: { accountId: number; passwordHash: string },
  sealedSecret: string,
  timeStep: number,
  recoveryCodeHashes: string[],
): Promise<boolean> {
  return transaction(async (query) => {
    if (!(await holdAccount(query, accountId, passwordHash))) return false;
    const added = await query(
      `INSERT INTO second_steps (account_id, secret, last_time_step, recovery_code_hashes)
       VALUES ($1, $2, $3, $4) ON CONFLICT (account_id) DO NOTHING RETURNING account_id`,
      [accountId, sealedSecret, timeStep, recoveryCodeHashes],
    );
    if (added.length === 0) return false;
    await query("DELETE FROM sessions WHERE account_id = $1", [accountId]);
    return true;
  });
}

/** Returns false when this code, or a later one, was used already. */
export async function spendTimeStep(accountId: number, timeStep: number): Promise<boolean> {
  // One statement, so of two requests with the same code only one changes the row.
  const used = await query(
    `UPDATE second_steps SET last_time_step = $2
      WHERE account_id = $1 AND last_time_step < $2 RETURNING account_id`,
    [accountId, timeStep],
  );
  return used.length === 1;
}

/** Returns false when there is no such code, or it was used already. */
export async function spendRecoveryCode(accountId: number, codeHash: string): Promise<boolean> {
  const used = await query(
    `UPDATE second_steps SET recovery_code_hashes = array_remove(recovery_code_hashes, $2)
      WHERE account_id = $1 AND $2 = ANY (recovery_code_hashes) RETURNING account_id`,
    [accountId, codeHash],
  );
  return used.length === 1;
}

export async function replaceRecoveryCodes(accountId: number, codeHashes: string[]) {
  await query("UPDATE second_steps SET recovery_code_hashes = $2 WHERE account_id = $1", [accountId, codeHashes]);
}

/**
 * Switches the second step off and ends the account's sessions and half-finished sign-ins.
 * Returns false, and changes nothing, when no account with this email has one.
 */
export function removeSecondStep(email: string): Promise<boolean> {
  return transaction(async (query) => {
    // The account first, so that a sign-in under way is either ended here or finds the step gone.
    const [account] = await query<{ id: number }>("SELECT id FROM accounts WHERE email = $1 FOR UPDATE", [email]);
    if (!account) return false;
    const removed = await query("DELETE FROM second_steps WHERE account_id = $1 RETURNING account_id", [account.id]);
    if (removed.length === 0) return false;
    await query("DELETE FROM sessions WHERE account_id = $1", [account.id]);
    await query("DELETE FROM pending_sign_ins WHERE account_id = $1", [account.id]);
    return true;
  });
}
