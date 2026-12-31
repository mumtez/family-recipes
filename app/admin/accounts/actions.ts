"use server";

import { createInviteLink } from "#lib/links.ts";
import { inviteForm } from "#lib/validation/invite.ts";
import { requireAdmin } from "../gate.ts";

type Typed = { displayName: string; email: string; role: string };
export type InviteState = Typed & { problem?: string | undefined; created?: { link: string; name: string } };

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

export async function invite(_previous: InviteState, formData: FormData): Promise<InviteState> {
  await requireAdmin();
  const typed = {
    displayName: text(formData.get("displayName")),
    email: text(formData.get("email")),
    role: text(formData.get("role")),
  };
  const form = inviteForm.safeParse(typed);
  if (!form.success) return { ...typed, problem: form.error.issues[0]?.message };

  const link = await createInviteLink(form.data);
  if (!link) return { ...typed, problem: "That email already has an account." };
  return { displayName: "", email: "", role: "member", created: { link, name: form.data.displayName } };
}
