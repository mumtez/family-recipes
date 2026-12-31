import type { RecipeStatus } from "#lib/permissions.ts";

/** A recipe's title as pages show it, so nobody takes a draft for a finished recipe. */
export function shownTitle({ title, status }: { title: string; status: RecipeStatus }): string {
  return status === "draft" ? `${title} (draft)` : title;
}
