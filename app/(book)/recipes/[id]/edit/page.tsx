import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canEditRecipe, canSeeEveryPerson, visibleRecipeStatuses } from "#lib/permissions.ts";
import { listPeople } from "#lib/queries/people.ts";
import { findRecipe, type Recipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import type { TypedRecipe } from "#lib/validation/recipe.ts";
import { BookPage } from "../../../book-page.tsx";
import { RecipeForm } from "../../recipe-form.tsx";
import { editRecipe } from "./actions.ts";

// Cached for one request, because the page and its title both need the recipe.
const loadRecipe = cache(async (id: string) => {
  const viewer = await currentViewer();
  const recipe = await findRecipe(addressId(id) ?? notFound(), visibleRecipeStatuses(viewer));
  if (!recipe || !canEditRecipe(viewer, recipe)) notFound();
  return recipe;
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]/edit">): Promise<Metadata> {
  const { status, title } = await loadRecipe((await params).id);
  return { title: `${status === "draft" ? "Finish" : "Edit"} “${title}”` };
}

/** A saved recipe as the form shows it. */
function asTyped(recipe: Recipe): TypedRecipe {
  return {
    title: recipe.title,
    arabicTitle: recipe.arabicTitle ?? "",
    person: String(recipe.personId),
    newName: "",
    newArabicName: "",
    newRelation: "",
    newStory: "",
    category: recipe.category ?? "",
    description: recipe.description ?? "",
    links: recipe.links.join("\n"),
    servings: String(recipe.servings ?? ""),
    prepMinutes: String(recipe.prepMinutes ?? ""),
    cookMinutes: String(recipe.cookMinutes ?? ""),
    ingredients: recipe.ingredients.join("\n"),
    steps: recipe.steps.join("\n"),
    notes: recipe.notes ?? "",
  };
}

export default async function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  const recipe = await loadRecipe((await params).id);
  return (
    <BookPage title={recipe.status === "draft" ? "Finish this draft" : "Edit this recipe"} arabicTitle={null}>
      <RecipeForm
        action={editRecipe}
        people={await listPeople({ everyone: canSeeEveryPerson(await currentViewer()) })}
        typed={asTyped(recipe)}
        recipeId={recipe.id}
        version={recipe.version}
        status={recipe.status}
      />
    </BookPage>
  );
}
