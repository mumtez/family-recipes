"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { canChangePhotos, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeCaption, deleteRecipePhoto, findPhoto, movePhoto, type PhotoMove } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { photoCaption, photoChoice, photoMove } from "#lib/validation/photo.ts";

export type PhotoState = {
  done?: string;
  problem?: string | undefined;
  /** How it was moved, if it was. */
  move?: PhotoMove;
  /** What was typed, given back only when it was not saved. */
  caption?: string;
};

const signedOut = "You are signed out. Sign in from another tab, then try again.";

/** The photo a form is about, its recipe, and what the viewer may see. Undefined for a visitor. */
async function openPhoto(formData: FormData) {
  const viewer = await currentViewer();
  if (!viewer) return undefined;
  const { photoId } = photoChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const owner = (await findPhoto(photoId))?.owner;
  if (!owner || !("recipeId" in owner)) notFound();
  const seen = visibleRecipeStatuses(viewer);
  const recipe = await findRecipe(owner.recipeId, seen);
  if (!recipe || !canChangePhotos(viewer, recipe)) notFound();
  return { photoId, recipeId: owner.recipeId, seen };
}

export async function placePhoto(_previous: PhotoState, formData: FormData): Promise<PhotoState> {
  const photo = await openPhoto(formData);
  if (!photo) return { problem: signedOut };
  const { move } = photoMove.safeParse(Object.fromEntries(formData)).data ?? notFound();

  const place = await movePhoto(photo.recipeId, photo.photoId, move, photo.seen);
  if (place === "not found") notFound();
  revalidatePath("/", "layout");
  return { move, done: place === 1 ? "This is the main photo now." : `This is photo ${place} now.` };
}

export async function captionPhoto(_previous: PhotoState, formData: FormData): Promise<PhotoState> {
  const typed = formData.get("caption");
  const caption = typeof typed === "string" ? typed : "";
  const photo = await openPhoto(formData);
  if (!photo) return { problem: signedOut, caption };
  const form = photoCaption.safeParse({ caption });
  if (!form.success) return { problem: form.error.issues[0]?.message, caption };

  if (!(await changeCaption(photo.photoId, form.data.caption))) notFound();
  revalidatePath("/", "layout");
  return { done: "The caption is saved." };
}

export async function removePhoto(_previous: PhotoState, formData: FormData): Promise<PhotoState> {
  const photo = await openPhoto(formData);
  if (!photo) return { problem: signedOut };

  if ((await deleteRecipePhoto(photo.recipeId, photo.photoId, photo.seen)) === "not found") notFound();
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  return { done: "The photo is removed." };
}
