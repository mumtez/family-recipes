import { query } from "#lib/db.ts";
import type { Role } from "#lib/permissions.ts";

type SignInAccount = { id: number; passwordHash: string; role: Role; hasSecondStep: boolean };

export async function findSignInAccount(email: string): Promise<SignInAccount | undefined> {
  const [account] = await query<SignInAccount>(
    `SELECT id, password_hash AS "passwordHash", role, second_steps.account_id IS NOT NULL AS "hasSecondStep"
       FROM accounts LEFT JOIN second_steps ON second_steps.account_id = accounts.id
      WHERE email = $1`,
    [email],
  );
  return account;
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
