import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RecipeStatus } from "#lib/permissions.ts";
import type { RecipeText } from "#lib/queries/recipes.ts";
import {
  checkRecipe,
  recipeFields,
  statusChoice,
  unknownPerson,
  type RecipeProblems,
  type TypedRecipe,
} from "#lib/validation/recipe.ts";

export type RecipeFormState = {
  typed: TypedRecipe;
  problems: RecipeProblems;
  /** Set when something other than a field is in the way. */
  message?: string;
  /** For a recipe being changed: the version on the screen, and what it was when the form opened. */
  version?: number;
  status?: RecipeStatus;
  /** Set when someone changed the recipe while this form was open. */
  newer?: Newer;
};

/** The newest version, for someone whose copy is older. */
export type Newer = { version: number; status: RecipeStatus; changedAt: string; changedBy: string };

/** What was typed, as it goes back into the form. */
export function readTyped(formData: FormData): TypedRecipe {
  const text = (name: string) => {
    const value = formData.get(name);
    // Browsers send every line break as two characters.
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
  };
  return Object.fromEntries(recipeFields.map((name) => [name, text(name)])) as TypedRecipe;
}

/** For someone who was signed out while typing. They keep the page, so that nothing typed is lost. */
export const signedOut =
  "Not saved: you are signed out. Sign in from another tab, then come back here and save again.";

/**
 * Checks the form, saves it with `save`, and opens the recipe. Returns the form with its
 * problems if it cannot be saved. Ask the permissions module before calling it.
 * `unsaid` is the status when no button was named: never one that surprises anyone.
 */
export async function saveRecipe(
  typed: TypedRecipe,
  formData: FormData,
  save: (recipe: RecipeText) => Promise<number | "no such person" | Newer>,
  unsaid: RecipeStatus = "draft",
): Promise<RecipeFormState> {
  const asked = statusChoice.safeParse(Object.fromEntries(formData)).data?.status;
  const checked = checkRecipe(typed, asked ?? unsaid);
  if ("problems" in checked) return { typed, problems: checked.problems };

  const saved = await save(checked.recipe);
  if (saved === "no such person") return { typed, problems: { person: unknownPerson } };
  if (typeof saved === "object") return { typed, problems: {}, newer: saved };
  revalidatePath("/", "layout");
  redirect(`/recipes/${saved}`);
}
