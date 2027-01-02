import type { Metadata } from "next";
import { loadChoices } from "../choices.ts";
import { requireReader } from "../load.ts";
import { MealForm } from "../meal-form.tsx";
import { MealPage } from "../meal-page.tsx";
import { postMeal } from "./actions.ts";

export async function generateMetadata(): Promise<Metadata> {
  await requireReader();
  return { title: "Add a meal" };
}

export default async function NewMealPage() {
  const viewer = await requireReader();
  return (
    <MealPage title="Add a meal" back={{ href: "/meals", text: "Back to meals" }}>
      <MealForm
        action={postMeal}
        {...await loadChoices(viewer)}
        // Whoever posts a meal was most likely there.
        typed={{ eatenOn: "", name: "", recipes: [], tagged: [String(viewer.id)] }}
      />
    </MealPage>
  );
}
