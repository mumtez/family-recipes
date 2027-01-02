import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { listRecipePhotos } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { currentViewer } from "#lib/session.ts";
import { siteName } from "../../../site-name.ts";
import { BookPage } from "../../book-page.tsx";
import page from "../../book-page.module.css";
import { CurrentLink } from "../../current-link.tsx";
import { PhotoFigure } from "../../photos/photo-figure.tsx";
import { ChangeLinks } from "./change-links.tsx";
import { Comments } from "./comments/comments.tsx";
import { DeleteRecipe } from "./delete/delete-recipe.tsx";
import { Favorite } from "./favorite/favorite.tsx";
import { AverageRating } from "./rating/average-rating.tsx";
import { YourRating } from "./rating/your-rating.tsx";
import { RecipeLinks } from "./recipe-links.tsx";
import styles from "./recipe.module.css";
import { Share } from "./share/share.tsx";

// Cached for one request, because the page and its title both need the recipe.
const loadRecipe = cache(async (id: string) => {
  const recipeId = addressId(id) ?? notFound();
  return (await findRecipe(recipeId, visibleRecipeStatuses(await currentViewer()))) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const recipe = await loadRecipe((await params).id);
  const title = shownTitle(recipe);
  // What a message shows below a shared link. Only published recipes can be shared.
  if (recipe.status !== "published") return { title };
  const description = recipe.description ? beginningOf(recipe.description) : `A recipe from ${recipe.personName}`;
  return { title, description, openGraph: { title, description, siteName: siteName.full, type: "article" } };
}

/** The first lines of a text, as one short line. */
function beginningOf(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= 160 ? line : `${line.slice(0, 160).replace(/\s?\S*$/, "")}…`;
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
      {recipe.status === "published" && <Share key={recipe.id} recipeId={recipe.id} title={recipe.title} />}
      <ChangeLinks recipe={recipe} hasPhotos={mainPhoto !== undefined} />
      {mainPhoto && <PhotoFigure photo={mainPhoto} name={recipe.title} />}
      {recipe.description && (
        <p className={page.story} dir="auto">
          {recipe.description}
        </p>
      )}
      <RecipeLinks lines={recipe.links} />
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
