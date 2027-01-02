import { visibleRecipeStatuses, type Viewer } from "#lib/permissions.ts";
import { listChoosable } from "#lib/queries/meals.ts";
import { listRecipes } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";

/** What the form of a meal offers: every recipe that the viewer may know about, and everyone with an account. */
export async function loadChoices(viewer: Viewer, mealId?: number) {
  const [recipes, accounts] = await Promise.all([listRecipes(visibleRecipeStatuses(viewer)), listChoosable(mealId)]);
  // Two people's versions of a dish can have the same title.
  const labelled = recipes.map((recipe) => ({ id: recipe.id, label: `${shownTitle(recipe)}, from ${recipe.personName}` }));
  return { recipes: labelled.toSorted((a, b) => a.label.localeCompare(b.label, "en")), accounts };
}
