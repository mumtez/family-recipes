import { query } from "#lib/db.ts";
import type { InvitedRole } from "#lib/permissions.ts";

export type NewInvite = { email: string; displayName: string; role: InvitedRole };

/**
 * Replaces any earlier invite for the same email.
 * Returns false, and adds nothing, when the email already has an account.
 */
export async function createInvite(tokenHash: string, invite: NewInvite, days: number): Promise<boolean> {
  await query("DELETE FROM invites WHERE expires_at <= now()");
  const added = await query(
    `INSERT INTO invites (token_hash, email, display_name, role, expires_at)
     SELECT $1, $2, $3, $4, now() + make_interval(days => $5)
      WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE email = $2)
     ON CONFLICT (email) DO UPDATE SET
       token_hash = EXCLUDED.token_hash, display_name = EXCLUDED.display_name,
       role = EXCLUDED.role, expires_at = EXCLUDED.expires_at
     RETURNING email`,
    [tokenHash, invite.email, invite.displayName, invite.role, days],
  );
  return added.length === 1;
}

/** The email an invite is for, while its link still works. */
export async function findInviteEmail(tokenHash: string): Promise<string | undefined> {
  const [invite] = await query<{ email: string }>(
    "SELECT email FROM invites WHERE token_hash = $1 AND expires_at > now()",
    [tokenHash],
  );
  return invite?.email;
}

/** Uses up an invite and makes its account, unless the link no longer works or the email has an account. */
export async function acceptInvite(
  tokenHash: string,
  passwordHash: string,
): Promise<{ accountId: number } | "no longer works" | "has an account"> {
  // One statement, so a link opened twice at the same moment makes one account.
  const [result] = await query<{ accountId: number | null; hasAccount: boolean }>(
    `WITH invite AS (
       SELECT email, EXISTS (SELECT FROM accounts WHERE accounts.email = invites.email) AS has_account
         FROM invites WHERE token_hash = $1 AND expires_at > now()
     ), used AS (
       DELETE FROM invites WHERE token_hash = $1 AND email IN (SELECT email FROM invite WHERE NOT has_account)
       RETURNING email, display_name, role
     ), added AS (
       INSERT INTO accounts (email, display_name, role, password_hash)
       SELECT email, display_name, role, $2 FROM used
       ON CONFLICT (email) DO NOTHING RETURNING id
     )
     SELECT (SELECT id FROM added) AS "accountId",
            EXISTS (SELECT FROM invite WHERE has_account)
              OR (EXISTS (SELECT FROM used) AND NOT EXISTS (SELECT FROM added)) AS "hasAccount"`,
    [tokenHash, passwordHash],
  );
  if (result?.accountId) return { accountId: result.accountId };
  return result?.hasAccount ? "has an account" : "no longer works";
}
