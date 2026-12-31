"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { clientAddress } from "#lib/client-address.ts";
import { canAdminister, canOpenSecondStep, mustSetUpSecondStep } from "#lib/permissions.ts";
import { checkCode, finishSetUp, renewRecoveryCodes, startSetUp } from "#lib/second-step.ts";
import { currentSessionHash, currentViewer, startSession } from "#lib/session.ts";
import { codeForm } from "#lib/validation/second-step.ts";

/** `recoveryCodes` are here once, right after they are made. Nothing can show them again. */
export type SecondStepState = { problem: string; recoveryCodes?: string[] };

const problems = {
  wrong: "That code is not right. Wait for the next one, then try again.",
  slowed: "Too many wrong codes. Try again later.",
  "already on": "The second step is on already. Sign out, then sign in with a code.",
};

/** Chooses the secret to show. The page then shows it. */
export async function start() {
  const viewer = await currentViewer();
  const sessionHash = await currentSessionHash();
  if (!viewer || !sessionHash || !mustSetUpSecondStep(viewer)) notFound();
  await startSetUp(sessionHash, viewer.id);
  redirect("/second-step");
}

/** Takes a correct code and gives recovery codes: the first set, or a new one in its place. */
export async function giveCode(_previous: SecondStepState, formData: FormData): Promise<SecondStepState> {
  const viewer = await currentViewer();
  const sessionHash = await currentSessionHash();
  if (!viewer || !sessionHash || !canOpenSecondStep(viewer)) notFound();

  const form = codeForm.safeParse(Object.fromEntries(formData));
  if (!form.success) return { problem: problems.wrong };
  const { code } = form.data;

  if (canAdminister(viewer)) {
    const check = await checkCode(viewer.id, code, clientAddress(await headers()));
    if (check !== "right") return { problem: problems[check] };
    return { problem: "", recoveryCodes: await renewRecoveryCodes(viewer.id) };
  }

  const result = await finishSetUp(sessionHash, viewer.id, code);
  if (typeof result === "string") return { problem: problems[result] };
  const { passwordHash } = result;
  if (!(await startSession({ accountId: viewer.id, passwordHash, provedSecondStep: true }))) redirect("/sign-in");
  return { problem: "", recoveryCodes: result.recoveryCodes };
}
