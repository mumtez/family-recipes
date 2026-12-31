"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientAddress } from "#lib/client-address.ts";
import { startPendingSignIn } from "#lib/pending-sign-in.ts";
import { mustSetUpSecondStep } from "#lib/permissions.ts";
import { startSession } from "#lib/session.ts";
import { checkPassword } from "#lib/sign-in.ts";
import { signInForm } from "#lib/validation/sign-in.ts";

export type SignInState = { email: string; problem: string };

const problems = {
  wrong: "That email and password do not match.",
  slowed: "Too many tries. Wait 15 minutes, then try again.",
};

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const typed = formData.get("email");
  const email = typeof typed === "string" ? typed : "";

  const form = signInForm.safeParse(Object.fromEntries(formData));
  if (!form.success) return { email, problem: problems.wrong };

  const address = clientAddress(await headers());
  const check = await checkPassword(form.data.email, form.data.password, address);
  if (typeof check === "string") return { email, problem: problems[check] };

  // Whoever has a second step is not signed in until app/sign-in/code/ has checked a code.
  if (check.hasSecondStep) {
    if (!(await startPendingSignIn(check))) return { email, problem: problems.wrong };
    redirect("/sign-in/code");
  }
  const { accountId, passwordHash } = check;
  if (!(await startSession({ accountId, passwordHash }))) return { email, problem: problems.wrong };
  redirect(mustSetUpSecondStep({ role: check.role, provedSecondStep: false }) ? "/second-step" : "/");
}
