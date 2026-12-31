"use server";

import { refresh, revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canBringBackVersions } from "#lib/permissions.ts";
import { bringBackVersion } from "#lib/queries/recipe-versions.ts";
import { currentViewer } from "#lib/session.ts";
import { versionChoice } from "#lib/validation/version.ts";
import type { Newer } from "../../../save-recipe.ts";
import { asNewer } from "../../newer.ts";

export type BringBackState = { problem?: string; newer?: Newer };

export async function bringBack(_previous: BringBackState, formData: FormData): Promise<BringBackState> {
  const viewer = await currentViewer();
  if (!viewer) return { problem: "You are signed out. Sign in and try again." };
  if (!canBringBackVersions(viewer)) notFound();

  const { recipeId, version, newest } = versionChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const result = await bringBackVersion(recipeId, version, newest, viewer.id);
  if (result === "gone") notFound();
  if (result !== "changed") {
    // So that the page compares with the newest version.
    refresh();
    return { newer: asNewer(result, viewer) };
  }
  revalidatePath("/", "layout");
  redirect(`/recipes/${recipeId}`);
}
