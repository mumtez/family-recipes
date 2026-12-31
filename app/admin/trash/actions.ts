"use server";

import { revalidatePath } from "next/cache";
import { canOpenTrash } from "#lib/permissions.ts";
import { restoreRecipe } from "#lib/queries/trash.ts";
import { trashForm } from "#lib/validation/trash.ts";
import { requireAdmin } from "../gate.ts";

export type RestoreState = { problem?: string; restored?: { id: number; title: string } };

export async function restore(_previous: RestoreState, formData: FormData): Promise<RestoreState> {
  await requireAdmin(canOpenTrash);
  const form = trashForm.safeParse(Object.fromEntries(formData));
  const restored = form.success ? await restoreRecipe(form.data.recipeId) : undefined;
  revalidatePath("/", "layout");
  // Restored from another tab, or its days ran out while this page was open.
  return restored ? { restored } : { problem: "That recipe is no longer in the trash." };
}
