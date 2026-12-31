"use server";

import { redirect } from "next/navigation";
import { hashPassword } from "#lib/passwords.ts";
import { findResetEmail, acceptPasswordReset } from "#lib/queries/password-resets.ts";
import { endSession } from "#lib/session.ts";
import { hashOf } from "#lib/tokens.ts";
import { choosePasswordForm, linkToken } from "#lib/validation/choose-password.ts";
import type { ChoosePasswordState } from "../choose-password.tsx";
import { noLongerWorks } from "../no-longer-works.ts";

export async function findReset(token: string): Promise<string | undefined> {
  const checked = linkToken.safeParse(token);
  return checked.success ? findResetEmail(hashOf(checked.data)) : undefined;
}

export async function changeMyPassword(
  _previous: ChoosePasswordState,
  formData: FormData,
): Promise<ChoosePasswordState> {
  // The link is the permission here. Without one that works, nothing costly happens.
  const token = linkToken.safeParse(formData.get("token"));
  const email = token.success ? await findResetEmail(hashOf(token.data)) : undefined;
  if (!token.success || !email) return { problem: noLongerWorks };

  const form = choosePasswordForm(email).safeParse(Object.fromEntries(formData));
  if (!form.success) return { problem: form.error.issues[0]?.message };

  const isChanged = await acceptPasswordReset(hashOf(token.data), await hashPassword(form.data.password));
  if (!isChanged) return { problem: noLongerWorks };
  // The link proves too little to sign anyone in: signing in may need more than a password.
  // Whoever was signed in here is signed out, or the sign-in page would send them away.
  await endSession();
  redirect("/sign-in?password=changed");
}
