"use server";

import { refresh, revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canRestoreVersions } from "#lib/permissions.ts";
import { restoreVersion } from "#lib/queries/recipe-versions.ts";
import { currentViewer } from "#lib/session.ts";
import { versionChoice } from "#lib/validation/version.ts";
import type { Newer } from "../../../save-recipe.ts";
import { asNewer } from "../../newer.ts";

export type RestoreState = { problem?: string; newer?: Newer };

export async function restore(_previous: RestoreState, formData: FormData): Promise<RestoreState> {
  const viewer = await currentViewer();
  if (!viewer) return { problem: "You are signed out. Sign in and try again." };
  if (!canRestoreVersions(viewer)) notFound();

  const { recipeId, version, newest } = versionChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const result = await restoreVersion(recipeId, version, newest, viewer.id);
  if (result === "gone") notFound();
  if (result !== "changed") {
    // So that the page compares with the newest version.
    refresh();
    return { newer: asNewer(result, viewer) };
  }
  revalidatePath("/", "layout");
  redirect(`/recipes/${recipeId}`);
}
