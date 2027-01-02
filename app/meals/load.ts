import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canChangeMeal, canSeeMeals, type Viewer } from "#lib/permissions.ts";
import { findMeal, type Meal } from "#lib/queries/meals.ts";
import { currentViewer } from "#lib/session.ts";

type Opened = { viewer: Viewer; meal: Meal };

/** Whoever is reading, if they may see meals. To anyone else the page does not exist. */
export async function requireReader(): Promise<Viewer> {
  const viewer = await currentViewer();
  return canSeeMeals(viewer) ? viewer : notFound();
}

// Cached for one request, because a page and its title both need the meal.
export const openMeal = cache(async (id: string): Promise<Opened> => {
  const viewer = await requireReader();
  return { viewer, meal: (await findMeal(addressId(id) ?? notFound())) ?? notFound() };
});

/** The same, for the pages that change the meal. */
export async function openMealToChange(id: string): Promise<Opened> {
  const opened = await openMeal(id);
  return canChangeMeal(opened.viewer, opened.meal) ? opened : notFound();
}
