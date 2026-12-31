"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientAddress } from "#lib/client-address.ts";
import { endPendingSignIn, pendingSignIn } from "#lib/pending-sign-in.ts";
import { checkCode, checkRecoveryCode } from "#lib/second-step.ts";
import { startSession } from "#lib/session.ts";
import { codeForm, recoveryCodeForm } from "#lib/validation/second-step.ts";

export type CodeState = { problem: string; usedRecoveryForm: boolean };

const problems = {
  wrong: "That code is not right. Each code works only once.",
  slowed: "Too many wrong codes. Use a recovery code, or try again later.",
  recoverySlowed: "Too many wrong codes. Wait 15 minutes, then try again.",
};

/** The second half of signing in, for whoever gave the right password a moment ago. */
export async function finishSignIn(_previous: CodeState, formData: FormData): Promise<CodeState> {
  const pending = await pendingSignIn();
  if (!pending) redirect("/sign-in");

  const fields = Object.fromEntries(formData);
  const address = clientAddress(await headers());
  const usedRecoveryForm = "recoveryCode" in fields;
  let check: "right" | "wrong" | "slowed" = "wrong";
  if (usedRecoveryForm) {
    const form = recoveryCodeForm.safeParse(fields);
    if (form.success) check = await checkRecoveryCode(pending.accountId, form.data.recoveryCode, address);
  } else {
    const form = codeForm.safeParse(fields);
    if (form.success) check = await checkCode(pending.accountId, form.data.code, address);
  }
  if (check === "slowed") {
    return { problem: usedRecoveryForm ? problems.recoverySlowed : problems.slowed, usedRecoveryForm };
  }
  if (check === "wrong") return { problem: problems.wrong, usedRecoveryForm };

  if (!(await endPendingSignIn())) redirect("/sign-in");
  if (!(await startSession({ ...pending, provedSecondStep: true }))) redirect("/sign-in");
  redirect("/");
}
