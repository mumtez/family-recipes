import type { Role } from "#lib/permissions.ts";
import { passwordMatches } from "#lib/passwords.ts";
import { findSignInAccount } from "#lib/queries/accounts.ts";
import { giveBackAttempt, takeAttempt, type Limit } from "#lib/rate-limit.ts";

const minutes = 15;

/** Emails count whether or not they have an account, so being slowed gives nothing away. */
function signInLimits(email: string, address: string | undefined): Limit[] {
  return [
    // Without an address this would be one count for everybody.
    ...(address ? [{ key: `sign-in from ${address}`, attempts: 30, minutes }] : []),
    { key: `sign-in to ${email} from ${address ?? "unknown"}`, attempts: 5, minutes },
    // Much higher, so that one stranger alone cannot keep the account's owner out.
    { key: `sign-in to ${email}`, attempts: 50, minutes },
  ];
}

/** Checks an email and password. It does not sign anyone in: `startSession` does. */
export async function checkPassword(
  email: string,
  password: string,
  address: string | undefined,
): Promise<{ accountId: number; passwordHash: string; role: Role; hasSecondStep: boolean } | "wrong" | "slowed"> {
  const limits = signInLimits(email, address);
  if (!(await takeAttempt(limits))) return "slowed";

  const account = await findSignInAccount(email);
  const matches = await passwordMatches(account?.passwordHash, password);
  if (!account || !matches) return "wrong";

  await giveBackAttempt(limits);
  const { id: accountId, passwordHash, role, hasSecondStep } = account;
  return { accountId, passwordHash, role, hasSecondStep };
}
