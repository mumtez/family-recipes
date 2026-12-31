"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canRateAndKeepFavorites, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeFavorite } from "#lib/queries/favorites.ts";
import { currentViewer } from "#lib/session.ts";
import { favoriteForm } from "#lib/validation/favorite.ts";

export async function setFavorite(formData: FormData): Promise<void> {
  const viewer = await currentViewer();
  // The form is only on pages of people who may, so the session has probably ended since.
  if (!canRateAndKeepFavorites(viewer)) redirect("/sign-in");

  const form = favoriteForm.safeParse(Object.fromEntries(formData));
  if (!form.success) notFound();

  const { recipeId, favorite } = form.data;
  const result = await changeFavorite(viewer.id, recipeId, favorite, visibleRecipeStatuses(viewer));
  if (result === "not found") notFound();
  // The contents beside the recipe may be showing only favorites.
  revalidatePath("/", "layout");
}
