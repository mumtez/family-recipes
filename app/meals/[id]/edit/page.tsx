import type { Metadata } from "next";
import { shownMealName } from "#lib/meal-rules.ts";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { listMealRecipes, listTagged } from "#lib/queries/meals.ts";
import { loadChoices } from "../../choices.ts";
import { openMealToChange } from "../../load.ts";
import { MealForm } from "../../meal-form.tsx";
import { MealPage } from "../../meal-page.tsx";
import { editMeal } from "./actions.ts";
import { DeleteMeal } from "./delete-meal.tsx";

export async function generateMetadata({ params }: PageProps<"/meals/[id]/edit">): Promise<Metadata> {
  return { title: `Edit “${shownMealName((await openMealToChange((await params).id)).meal)}”` };
}

export default async function EditMealPage({ params }: PageProps<"/meals/[id]/edit">) {
  const { viewer, meal } = await openMealToChange((await params).id);
  const [choices, recipes, tagged] = await Promise.all([
    loadChoices(viewer, meal.id),
    listMealRecipes(meal.id, visibleRecipeStatuses(viewer)),
    listTagged(meal.id),
  ]);
  const typed = {
    eatenOn: meal.eatenOn,
    name: meal.name ?? "",
    recipes: recipes.map(({ id, chefId }) => ({ recipe: String(id), chef: chefId === null ? "" : String(chefId) })),
    tagged: tagged.map(({ id }) => String(id)),
  };
  return (
    <MealPage title="Edit this meal" back={{ href: `/meals/${meal.id}`, text: "Back to the meal" }}>
      <MealForm action={editMeal} {...choices} typed={typed} mealId={meal.id} />
      <h2>Delete this meal</h2>
      <DeleteMeal id={meal.id} />
    </MealPage>
  );
}
