import { createInvite, type NewInvite } from "#lib/queries/invites.ts";
import { createPasswordReset } from "#lib/queries/password-resets.ts";
import { hashOf, newToken } from "#lib/tokens.ts";

// The links the admin sends people. The site sends no email, so each is shown once to be copied.

const INVITE_DAYS = 7;
const RESET_MINUTES = 60;

/**
 * The token goes after "#", which browsers never send. So it stays out of server logs and
 * Referer headers, and an app that fetches a preview of the link cannot use it up.
 */
const linkTo = (page: string, token: string) => `${process.env.APP_ORIGIN}/${page}#${token}`;

/** Returns undefined, and makes no link, when the email already has an account. */
export async function createInviteLink(invite: NewInvite): Promise<string | undefined> {
  const token = newToken();
  return (await createInvite(hashOf(token), invite, INVITE_DAYS)) ? linkTo("invite", token) : undefined;
}

/** Returns undefined, and makes no link, when there is no such account or it is disabled. */
export async function createResetLink(accountId: number): Promise<string | undefined> {
  const token = newToken();
  return (await createPasswordReset(hashOf(token), accountId, RESET_MINUTES))
    ? linkTo("reset-password", token)
    : undefined;
}
