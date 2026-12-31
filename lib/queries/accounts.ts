import { query, transaction, type Query } from "#lib/db.ts";
import type { Role } from "#lib/permissions.ts";

type SignInAccount = { id: number; passwordHash: string; role: Role; hasSecondStep: boolean };

/** A disabled account is not found, so it gets the same answer as one that does not exist. */
export async function findSignInAccount(email: string): Promise<SignInAccount | undefined> {
  const [account] = await query<SignInAccount>(
    // Someone who is no longer an admin has no page for a second step, so none is asked for.
    `SELECT id, password_hash AS "passwordHash", role,
            role = 'admin' AND second_steps.account_id IS NOT NULL AS "hasSecondStep"
       FROM accounts LEFT JOIN second_steps ON second_steps.account_id = accounts.id
      WHERE email = $1 AND NOT disabled`,
    [email],
  );
  return account;
}

/** An account whose password was given. `passwordHash` is the stored one that it matched. */
export type ProvenPassword = { accountId: number; passwordHash: string };

/**
 * Whether the account can still sign in with the password that was checked. Until the end of the
 * transaction nobody can change that, so whatever the caller adds is there for a change to end.
 */
export async function holdAccount(query: Query, id: number, passwordHash: string): Promise<boolean> {
  const held = await query("SELECT id FROM accounts WHERE id = $1 AND password_hash = $2 AND NOT disabled FOR SHARE", [
    id,
    passwordHash,
  ]);
  return held.length === 1;
}

/** Ends the account's sessions and half-finished sign-ins. */
export async function endSignIns(query: Query, accountId: number) {
  await query("DELETE FROM sessions WHERE account_id = $1", [accountId]);
  await query("DELETE FROM pending_sign_ins WHERE account_id = $1", [accountId]);
}

type NewAccount = { email: string; displayName: string; passwordHash: string; role: Role };

/** Returns false, and adds nothing, when the email already has an account. */
export async function createAccount(account: NewAccount): Promise<boolean> {
  const added = await query(
    `INSERT INTO accounts (email, display_name, password_hash, role) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [account.email, account.displayName, account.passwordHash, account.role],
  );
  return added.length === 1;
}

export type AccountSummary = { id: number; displayName: string; email: string; role: Role; disabled: boolean };

const summaries = 'SELECT id, display_name AS "displayName", email, role, disabled FROM accounts';

export function listAccounts(): Promise<AccountSummary[]> {
  return query<AccountSummary>(`${summaries} ORDER BY lower(display_name), id`);
}

export async function findAccount(id: number): Promise<AccountSummary | undefined> {
  const [account] = await query<AccountSummary>(`${summaries} WHERE id = $1`, [id]);
  return account;
}

export type AccountChange = Partial<Pick<AccountSummary, "role" | "disabled">>;

/**
 * Changes an account's role or disables or enables it, and ends its sessions and half-finished sign-ins.
 * Whatever would leave the site without an admin who can sign in is refused.
 */
export function changeAccount(
  id: number,
  change: AccountChange,
): Promise<"changed" | "unchanged" | "last admin" | "not found"> {
  return transaction(async (query) => {
    // Locking every admin makes two such changes take turns, so each sees what the other left.
    // Always in the same order, or they could wait for each other for ever.
    const locked = await query<Pick<AccountSummary, "id" | "role" | "disabled">>(
      `SELECT id, role, disabled FROM accounts
        WHERE id = $1 OR (role = 'admin' AND NOT disabled) ORDER BY id FOR UPDATE`,
      [id],
    );
    const account = locked.find((row) => row.id === id);
    if (!account) return "not found";

    const { role, disabled } = { ...account, ...change };
    if (role === account.role && disabled === account.disabled) return "unchanged";
    const isAdminAfter = role === "admin" && !disabled;
    const isAdminNow = account.role === "admin" && !account.disabled;
    if (isAdminNow && !isAdminAfter && locked.length === 1) return "last admin";

    await query("UPDATE accounts SET role = $2, disabled = $3 WHERE id = $1", [id, role, disabled]);
    await endSignIns(query, id);
    if (disabled) await query("DELETE FROM password_resets WHERE account_id = $1", [id]);
    return "changed";
  });
}
