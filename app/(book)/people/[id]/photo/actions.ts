"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { deletePersonPhoto } from "#lib/queries/photos.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { personChoice } from "#lib/validation/person.ts";
import { openPersonPhoto } from "./open-person-photo.ts";

export type RemoveState = { problem?: string; done?: string };

export async function removePersonPhoto(_previous: RemoveState, formData: FormData): Promise<RemoveState> {
  const viewer = await currentViewer();
  if (!viewer) return { problem: "You are signed out. Sign in from another tab, then try again." };
  const { personId } = personChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const { mayChange } = (await openPersonPhoto(viewer, personId)) ?? notFound();

  const result = await deletePersonPhoto(personId, mayChange);
  if (result === "not found") notFound();
  // This page is no longer theirs to open.
  if (result === "taken") redirect(`/people/${personId}?problem=taken`);
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  return { done: "The photo is removed." };
}
