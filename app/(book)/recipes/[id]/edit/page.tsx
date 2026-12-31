import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canFinishDraft, visibleRecipeStatuses } from "#lib/permissions.ts";
import { listPeople } from "#lib/queries/people.ts";
import { findRecipe, type Recipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import type { TypedRecipe } from "#lib/validation/recipe.ts";
import { BookPage } from "../../../book-page.tsx";
import { RecipeForm } from "../../recipe-form.tsx";
import { finishDraft } from "./actions.ts";

// Cached for one request, because the page and its title both need the draft.
const loadDraft = cache(async (id: string) => {
  const viewer = await currentViewer();
  const recipe = await findRecipe(addressId(id) ?? notFound(), visibleRecipeStatuses(viewer));
  if (!recipe || !canFinishDraft(viewer, recipe)) notFound();
  return recipe;
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]/edit">): Promise<Metadata> {
  return { title: `Finish “${(await loadDraft((await params).id)).title}”` };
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
    servings: String(recipe.servings ?? ""),
    prepMinutes: String(recipe.prepMinutes ?? ""),
    cookMinutes: String(recipe.cookMinutes ?? ""),
    ingredients: recipe.ingredients.join("\n"),
    steps: recipe.steps.join("\n"),
    notes: recipe.notes ?? "",
  };
}

export default async function FinishDraftPage({ params }: PageProps<"/recipes/[id]/edit">) {
  const draft = await loadDraft((await params).id);
  return (
    <BookPage title="Finish this draft" arabicTitle={null}>
      <RecipeForm
        action={finishDraft}
        people={await listPeople({ everyone: true })}
        typed={asTyped(draft)}
        recipeId={draft.id}
      />
    </BookPage>
  );
}
