import type { Recipe } from "#lib/queries/recipes.ts";
import type { RecipePart } from "#lib/queries/recipe-versions.ts";

/** What each part is called within a sentence. */
export const partNames: Record<RecipePart, string> = {
  title: "title",
  arabicTitle: "Arabic title",
  person: "who it is from",
  category: "category",
  description: "description",
  links: "links",
  servings: "servings",
  prepMinutes: "prep minutes",
  cookMinutes: "cook minutes",
  ingredients: "ingredients",
  steps: "method",
  notes: "notes",
};

/** A part of a recipe as lines of text, without any when it is empty. */
export function linesOf(recipe: Omit<Recipe, "id" | "personId" | "enteredBy">, part: RecipePart): string[] {
  const value = part === "person" ? recipe.personName : recipe[part];
  if (value === null) return [];
  return Array.isArray(value) ? value : String(value).split("\n");
}
