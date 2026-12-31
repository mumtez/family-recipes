import { query } from "#lib/db.ts";

/** Keeps the first secret a browser asks for, so asking twice does not undo what was scanned. */
export async function saveSetUpSecret(sessionHash: string, sealedSecret: string) {
  await query("UPDATE sessions SET set_up_secret = $2 WHERE token_hash = $1 AND set_up_secret IS NULL", [
    sessionHash,
    sealedSecret,
  ]);
}

export async function findSetUpSecret(sessionHash: string): Promise<string | undefined> {
  const [row] = await query<{ secret: string | null }>(
    "SELECT set_up_secret AS secret FROM sessions WHERE token_hash = $1",
    [sessionHash],
  );
  return row?.secret ?? undefined;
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

/**
 * Switches the second step on and ends every session of the account, since each gave only a
 * password. Returns false, and changes nothing, when it is on already.
 */
export async function createSecondStep(
  accountId: number,
  sealedSecret: string,
  timeStep: number,
  recoveryCodeHashes: string[],
): Promise<boolean> {
  const added = await query(
    `WITH added AS (
       INSERT INTO second_steps (account_id, secret, last_time_step, recovery_code_hashes)
       VALUES ($1, $2, $3, $4) ON CONFLICT (account_id) DO NOTHING RETURNING account_id
     ), ended AS (
       DELETE FROM sessions WHERE account_id IN (SELECT account_id FROM added)
     )
     SELECT account_id FROM added`,
    [accountId, sealedSecret, timeStep, recoveryCodeHashes],
  );
  return added.length === 1;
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
export async function removeSecondStep(email: string): Promise<boolean> {
  const removed = await query(
    `WITH removed AS (
       DELETE FROM second_steps WHERE account_id = (SELECT id FROM accounts WHERE email = $1)
       RETURNING account_id
     ), ended AS (
       DELETE FROM sessions WHERE account_id IN (SELECT account_id FROM removed)
     ), dropped AS (
       DELETE FROM pending_sign_ins WHERE account_id IN (SELECT account_id FROM removed)
     )
     SELECT account_id FROM removed`,
    [email],
  );
  return removed.length === 1;
}
