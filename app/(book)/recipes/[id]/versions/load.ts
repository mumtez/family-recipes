import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canBringBackVersions, visibleRecipeStatuses } from "#lib/permissions.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";

/** The recipe, for someone who may see its earlier versions. Cached for one request. */
export const loadRecipeWithVersions = cache(async (id: string) => {
  const viewer = await currentViewer();
  if (!canBringBackVersions(viewer)) notFound();
  return (await findRecipe(addressId(id) ?? notFound(), visibleRecipeStatuses(viewer))) ?? notFound();
});
