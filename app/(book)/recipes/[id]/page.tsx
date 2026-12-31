import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canChangePhotos, canFinishDraft, visibleRecipeStatuses } from "#lib/permissions.ts";
import { listRecipePhotos } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { currentViewer } from "#lib/session.ts";
import { BookPage } from "../../book-page.tsx";
import page from "../../book-page.module.css";
import { CurrentLink } from "../../current-link.tsx";
import { PhotoFigure } from "../../photos/photo-figure.tsx";
import { Comments } from "./comments/comments.tsx";
import { DeleteRecipe } from "./delete/delete-recipe.tsx";
import { Favorite } from "./favorite/favorite.tsx";
import { AverageRating } from "./rating/average-rating.tsx";
import { YourRating } from "./rating/your-rating.tsx";
import styles from "./recipe.module.css";

// Cached for one request, because the page and its title both need the recipe.
const loadRecipe = cache(async (id: string) => {
  const recipeId = addressId(id) ?? notFound();
  return (await findRecipe(recipeId, visibleRecipeStatuses(await currentViewer()))) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  return { title: shownTitle(await loadRecipe((await params).id)) };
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
  const [mainPhoto, ...morePhotos] = await listRecipePhotos(recipe.id);
  const viewer = await currentViewer();
  const summary = facts(recipe.servings, recipe.prepMinutes, recipe.cookMinutes);

  return (
    <BookPage title={shownTitle(recipe)} arabicTitle={recipe.arabicTitle}>
      <p className={page.quiet}>
        From{" "}
        <CurrentLink href={`/people/${recipe.personId}`} className={styles.person}>
          <bdi>{recipe.personName}</bdi>
        </CurrentLink>
      </p>
      <AverageRating recipeId={recipe.id} />
      {canFinishDraft(viewer, recipe) && (
        <p>
          <CurrentLink href={`/recipes/${recipe.id}/edit`} className={styles.finish}>
            Finish this draft
          </CurrentLink>
        </p>
      )}
      {canChangePhotos(viewer, recipe) && (
        <p>
          <CurrentLink href={`/recipes/${recipe.id}/photos`} className={styles.finish}>
            {mainPhoto ? "Change photos" : "Add photos"}
          </CurrentLink>
        </p>
      )}
      {mainPhoto && <PhotoFigure photo={mainPhoto} name={recipe.title} />}
      {recipe.description && (
        <p className={page.story} dir="auto">
          {recipe.description}
        </p>
      )}
      {summary && <p className={page.quiet}>{summary}</p>}

      {/* A draft may not have these yet. */}
      {recipe.ingredients.length > 0 && (
        <>
          <h2>Ingredients</h2>
          <ul className={styles.ingredients}>
            {recipe.ingredients.map((line, index) => (
              <li key={index} dir="auto">
                {line}
              </li>
            ))}
          </ul>
        </>
      )}
      {recipe.steps.length > 0 && (
        <>
          <h2>Method</h2>
          <ol className={styles.steps}>
            {recipe.steps.map((step, index) => (
              <li key={index} dir="auto">
                {step}
              </li>
            ))}
          </ol>
        </>
      )}

      {recipe.notes && (
        <>
          <h2>Notes</h2>
          <p className={styles.notes} dir="auto">
            {recipe.notes}
          </p>
        </>
      )}

      <YourRating recipeId={recipe.id} />
      <Favorite recipeId={recipe.id} />
      {morePhotos.length > 0 && (
        <section aria-labelledby="more-photos">
          <h2 id="more-photos">More photos</h2>
          {morePhotos.map((photo) => (
            <PhotoFigure key={photo.id} photo={photo} name={recipe.title} isLazy />
          ))}
        </section>
      )}
      <Comments recipeId={recipe.id} />
      <DeleteRecipe recipe={recipe} />
    </BookPage>
  );
}
