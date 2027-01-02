"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { canChangeMeal } from "#lib/permissions.ts";
import { deleteMealPhoto, findMealPhoto } from "#lib/queries/meal-photos.ts";
import { findMeal } from "#lib/queries/meals.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { photoChoice } from "#lib/validation/photo.ts";

export type RemovePhotoState = { done?: string; problem?: string };

export async function removeMealPhoto(_previous: RemovePhotoState, formData: FormData): Promise<RemovePhotoState> {
  const viewer = await currentViewer();
  if (!viewer) return { problem: "You are signed out. Sign in from another tab, then try again." };
  const { photoId } = photoChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const photo = (await findMealPhoto(photoId)) ?? notFound();
  const meal = (await findMeal(photo.mealId)) ?? notFound();
  if (!canChangeMeal(viewer, meal)) notFound();

  await deleteMealPhoto(photoId);
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  return { done: "The photo is removed." };
}
