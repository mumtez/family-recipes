import { z } from "zod";
import { newPassword } from "./new-account.ts";

/** The token is checked against the stored links, so here it only has to be text of our size. */
export const linkToken = z.string().regex(/^[\w-]{43}$/);

export function choosePasswordForm(accountEmail: string) {
  return z
    .object({ password: newPassword(accountEmail), passwordAgain: z.string() })
    .refine(({ password, passwordAgain }) => password === passwordAgain, "The passwords are not the same.");
}
