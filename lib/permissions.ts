// Every rule about who may see or do what. Pages, actions and queries ask here.

export type Role = "member" | "contributor" | "admin";

/** Whoever is signed in. A visitor has no viewer. `currentViewer` in lib/session.ts finds it. */
export type Viewer = { id: number; displayName: string; role: Role };

export type RecipeStatus = "draft" | "published";

/** The recipes someone may know about. Anything else is "not found" to them. */
export function visibleRecipeStatuses(): RecipeStatus[] {
  return ["published"];
}
