// Every rule about who may see or do what. Pages, actions and queries ask here.

export type RecipeStatus = "draft" | "published";

/** The recipes someone may know about. Anything else is "not found" to them. */
export function visibleRecipeStatuses(): RecipeStatus[] {
  return ["published"];
}
