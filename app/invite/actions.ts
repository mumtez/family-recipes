"use server";

import { redirect } from "next/navigation";
import { hashPassword } from "#lib/passwords.ts";
import { acceptInvite, findInviteEmail } from "#lib/queries/invites.ts";
import { startSession } from "#lib/session.ts";
import { hashOf } from "#lib/tokens.ts";
import { choosePasswordForm, linkToken } from "#lib/validation/choose-password.ts";
import type { ChoosePasswordState } from "../choose-password.tsx";
import { noLongerWorks } from "../no-longer-works.ts";

const problems = {
  "no longer works": noLongerWorks,
  "has an account": "This email already has an account. Sign in with it, or ask the admin for a reset link.",
};

export async function findInvite(token: string): Promise<string | undefined> {
  const checked = linkToken.safeParse(token);
  return checked.success ? findInviteEmail(hashOf(checked.data)) : undefined;
}

export async function createMyAccount(
  _previous: ChoosePasswordState,
  formData: FormData,
): Promise<ChoosePasswordState> {
  // The link is the permission here. Without one that works, nothing costly happens.
  const token = linkToken.safeParse(formData.get("token"));
  const email = token.success ? await findInviteEmail(hashOf(token.data)) : undefined;
  if (!token.success || !email) return { problem: noLongerWorks };

  const form = choosePasswordForm(email).safeParse(Object.fromEntries(formData));
  if (!form.success) return { problem: form.error.issues[0]?.message };

  const passwordHash = await hashPassword(form.data.password);
  const result = await acceptInvite(hashOf(token.data), passwordHash);
  if (typeof result === "string") return { problem: problems[result] };
  // An invite is never for an admin, so there is no second step to prove.
  await startSession({ ...result, passwordHash });
  redirect("/");
}
