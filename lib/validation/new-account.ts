import { z } from "zod";
import commonPasswords from "#lib/common-passwords/list.json" with { type: "json" };
import { PASSWORD_MAX } from "./fields.ts";

const common = new Set(commonPasswords);
const siteNames = ["familyrecipes", "familysrecipes", "ourfamilyrecipes", "ourfamilysrecipes"];
const lettersOnly = (text: string) => text.toLowerCase().replace(/[^\p{L}]/gu, "");

export const displayName = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(60, "Use at most 60 characters.")
  .regex(/^\P{Cc}*$/u, "Use a name on one line.");

/** The rules for choosing a password, for an account with this email. */
export function newPassword(accountEmail: string) {
  return z
    .string()
    .min(12, "Use at least 12 characters.")
    .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)
    .refine((password) => !common.has(password.toLowerCase()), "That password is too common. Choose another.")
    .refine(
      (password) =>
        password.toLowerCase() !== accountEmail.toLowerCase() && !siteNames.includes(lettersOnly(password)),
      "That password is too easy to guess. Choose another.",
    );
}
