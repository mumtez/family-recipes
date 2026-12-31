"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { deletePersonPhoto } from "#lib/queries/photos.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { personChoice } from "#lib/validation/photo.ts";
import { findChangeablePerson } from "./find-changeable-person.ts";

export type RemoveState = { problem?: string; done?: string };

export async function removePersonPhoto(_previous: RemoveState, formData: FormData): Promise<RemoveState> {
  const viewer = await currentViewer();
  if (!viewer) return { problem: "You are signed out. Sign in from another tab, then try again." };
  const { personId } = personChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  if (!(await findChangeablePerson(viewer, personId))) notFound();

  await deletePersonPhoto(personId);
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  return { done: "The photo is removed." };
}
