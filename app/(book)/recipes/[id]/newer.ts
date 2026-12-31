import type { Viewer } from "#lib/permissions.ts";
import type { NewerVersion } from "#lib/queries/recipe-versions.ts";
import type { Newer } from "../save-recipe.ts";

/** The newest version, in the words shown to someone whose copy is older. */
export function asNewer({ version, status, changedAt, changedById, changedByName }: NewerVersion, viewer: Viewer): Newer {
  return {
    version,
    status,
    changedAt: changedAt.toISOString(),
    changedBy: changedById === viewer.id ? "You" : (changedByName ?? "Someone"),
  };
}
