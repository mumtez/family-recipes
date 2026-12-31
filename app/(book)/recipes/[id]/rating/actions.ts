"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canRateAndKeepFavorites, visibleRecipeStatuses } from "#lib/permissions.ts";
import { changeRating } from "#lib/queries/ratings.ts";
import { currentViewer } from "#lib/session.ts";
import { ratingForm } from "#lib/validation/rating.ts";

export type RatingState = { problem?: string };

export async function rate(_previous: RatingState, formData: FormData): Promise<RatingState> {
  const viewer = await currentViewer();
  // The form is only on pages of people who may, so the session has probably ended since.
  if (!canRateAndKeepFavorites(viewer)) redirect("/sign-in");

  const form = ratingForm.safeParse(Object.fromEntries(formData));
  if (!form.success) {
    if (form.error.issues.some(({ path }) => path[0] === "recipeId")) notFound();
    return { problem: "Choose 1 to 5 stars first." };
  }

  const { recipeId, stars } = form.data;
  const result = await changeRating(viewer.id, recipeId, stars, visibleRecipeStatuses(viewer));
  if (result === "not found") notFound();
  refresh();
  return {};
}
