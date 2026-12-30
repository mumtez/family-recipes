import { query } from "#lib/db.ts";
import type { Role } from "#lib/permissions.ts";

export async function findSignInAccount(
  email: string,
): Promise<{ id: number; passwordHash: string } | undefined> {
  const [account] = await query<{ id: number; passwordHash: string }>(
    'SELECT id, password_hash AS "passwordHash" FROM accounts WHERE email = $1',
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
