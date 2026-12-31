"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { createResetLink } from "#lib/links.ts";
import { changeAccount, type AccountChange } from "#lib/queries/accounts.ts";
import { accessForm, resetLinkForm, roleForm } from "#lib/validation/change-account.ts";
import { requireAdmin } from "../../gate.ts";
import { roleNames } from "../../role-names.ts";

export type ChangeState = {
  problem?: string | undefined;
  done?: string;
  /** What was chosen, given back only when it was not saved. */
  role?: string;
};

export async function changeRole(_previous: ChangeState, formData: FormData): Promise<ChangeState> {
  const viewer = await requireAdmin();
  const role = String(formData.get("role"));
  const form = roleForm.safeParse(Object.fromEntries(formData));
  if (!form.success) return { problem: form.error.issues[0]?.message, role };
  const state = await change(viewer.id, form.data, `The role is now ${roleNames[form.data.role]}.`);
  return state.problem ? { ...state, role } : state;
}

export async function changeAccess(_previous: ChangeState, formData: FormData): Promise<ChangeState> {
  const viewer = await requireAdmin();
  const form = accessForm.safeParse(Object.fromEntries(formData));
  if (!form.success) return { problem: form.error.issues[0]?.message };
  return change(viewer.id, form.data, form.data.disabled ? "The account is disabled." : "The account is enabled.");
}

export type ResetLinkState = { problem?: string; link?: string };

export async function makeResetLink(_previous: ResetLinkState, formData: FormData): Promise<ResetLinkState> {
  await requireAdmin();
  const form = resetLinkForm.safeParse(Object.fromEntries(formData));
  const link = form.success ? await createResetLink(form.data.accountId) : undefined;
  return link ? { link } : { problem: "This account cannot get a reset link. It may have been disabled." };
}

async function change(viewerId: number, { accountId, ...change }: AccountChange & { accountId: number }, done: string): Promise<ChangeState> {
  const result = await changeAccount(accountId, change);
  if (result === "not found") notFound();
  if (result === "last admin") return { problem: "This is the only admin. Make someone else an admin first." };
  // Changing your own account ended your own session.
  if (result === "changed" && accountId === viewerId) redirect("/sign-in");
  refresh();
  return { done };
}
