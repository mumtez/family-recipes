import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canAddRecipes, canSeeEveryPerson } from "#lib/permissions.ts";
import { listPeople } from "#lib/queries/people.ts";
import { currentViewer } from "#lib/session.ts";
import { recipeFields, someoneNew, type TypedRecipe } from "#lib/validation/recipe.ts";
import { BookPage } from "../../book-page.tsx";
import { RecipeForm } from "../recipe-form.tsx";
import { addNewRecipe } from "./actions.ts";

async function requireContributor() {
  if (!canAddRecipes(await currentViewer())) notFound();
}

export async function generateMetadata(): Promise<Metadata> {
  await requireContributor();
  return { title: "Add a recipe" };
}

export default async function NewRecipePage() {
  await requireContributor();
  const people = await listPeople({ everyone: canSeeEveryPerson(await currentViewer()) });
  const empty = Object.fromEntries(recipeFields.map((name) => [name, ""])) as TypedRecipe;

  return (
    <BookPage title="Add a recipe" arabicTitle={null}>
      <RecipeForm
        action={addNewRecipe}
        people={people}
        // With nobody to choose from, the first recipe has to come from someone new.
        typed={{ ...empty, person: people.length === 0 ? someoneNew : "" }}
      />
    </BookPage>
  );
}
