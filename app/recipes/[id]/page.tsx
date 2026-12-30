import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import styles from "./recipe.module.css";

// Cached for one request, because the page and its title both need the recipe.
const loadRecipe = cache(async (id: string) => {
  // Up to nine digits always fits a PostgreSQL integer.
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return (await findRecipe(Number(id), visibleRecipeStatuses())) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const { title } = await loadRecipe((await params).id);
  return { title };
}

/** "Serves 6. Prep 15 min, cook 50 min." with only the parts that are known. */
function facts(servings: number | null, prepMinutes: number | null, cookMinutes: number | null) {
  const times = [
    prepMinutes !== null && `prep ${prepMinutes} min`,
    cookMinutes !== null && `cook ${cookMinutes} min`,
  ].filter((part) => part !== false);
  const sentences = [servings !== null ? `Serves ${servings}` : "", times.join(", ")];
  return sentences
    .filter((sentence) => sentence !== "")
    .map((sentence) => `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`)
    .join(" ");
}

export default async function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  const recipe = await loadRecipe((await params).id);
  const summary = facts(recipe.servings, recipe.prepMinutes, recipe.cookMinutes);

  return (
    <main className="book">
      <article className={styles.page}>
        <h1 dir="auto">{recipe.title}</h1>
        {recipe.arabicTitle && (
          <p className={styles.arabicTitle}>
            <span lang="ar" dir="rtl">{recipe.arabicTitle}</span>
          </p>
        )}
        <p className={styles.quiet}>
          From <bdi>{recipe.personName}</bdi>
        </p>
        {recipe.description && (
          <p className={styles.story} dir="auto">
            {recipe.description}
          </p>
        )}
        {summary && <p className={styles.quiet}>{summary}</p>}

        <h2>Ingredients</h2>
        <ul className={styles.ingredients}>
          {recipe.ingredients.map((line, index) => (
            <li key={index} dir="auto">
              {line}
            </li>
          ))}
        </ul>

        <h2>Method</h2>
        <ol className={styles.steps}>
          {recipe.steps.map((step, index) => (
            <li key={index} dir="auto">
              {step}
            </li>
          ))}
        </ol>

        {recipe.notes && (
          <>
            <h2>Notes</h2>
            <p className={styles.notes} dir="auto">
              {recipe.notes}
            </p>
          </>
        )}
      </article>
    </main>
  );
}
