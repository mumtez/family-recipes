"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientAddress } from "#lib/client-address.ts";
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

  // The password is proven and nobody is signed in yet, so a second step can go here.
  await startSession(check.accountId);
  redirect("/");
}
