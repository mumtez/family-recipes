import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canChangePhotos, visibleRecipeStatuses } from "#lib/permissions.ts";
import { asPhotoProblem, PHOTOS_PER_RECIPE } from "#lib/photo-rules.ts";
import { findPersonPhoto, listRecipePhotos } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { currentViewer } from "#lib/session.ts";
import { BookPage } from "../../../book-page.tsx";
import page from "../../../book-page.module.css";
import { CurrentLink } from "../../../current-link.tsx";
import { findChangeablePerson } from "../../../people/[id]/photo/find-changeable-person.ts";
import { UploadForm } from "../../../photos/upload-form.tsx";
import styles from "../../../photos/photos.module.css";
import { PhotoList } from "./photo-list.tsx";

// Cached for one request, because the page and its title both need the recipe.
const loadRecipe = cache(async (id: string) => {
  const viewer = await currentViewer();
  const recipe = await findRecipe(addressId(id) ?? notFound(), visibleRecipeStatuses(viewer));
  if (!recipe || !canChangePhotos(viewer, recipe)) notFound();
  return recipe;
});

export async function generateMetadata({ params }: PageProps<"/recipes/[id]/photos">): Promise<Metadata> {
  return { title: `Photos of “${(await loadRecipe((await params).id)).title}”` };
}

export default async function RecipePhotosPage({ params, searchParams }: PageProps<"/recipes/[id]/photos">) {
  const recipe = await loadRecipe((await params).id);
  const photos = await listRecipePhotos(recipe.id);
  const room = PHOTOS_PER_RECIPE - photos.length;
  const canAddPerson =
    (await findChangeablePerson(await currentViewer(), recipe.personId)) !== undefined &&
    (await findPersonPhoto(recipe.personId)) === undefined;

  return (
    <BookPage title="Photos" arabicTitle={null}>
      <p className={page.quiet}>
        Of{" "}
        <CurrentLink href={`/recipes/${recipe.id}`} className={styles.back}>
          <bdi>{shownTitle(recipe)}</bdi>
        </CurrentLink>
      </p>
      <p className={page.quiet}>
        {room === 0
          ? "This recipe has 10 photos, which is the most it can have."
          : "A recipe can have up to 10 photos. The first one is the main photo, at the top of the recipe."}
      </p>
      <UploadForm
        action={`/recipes/${recipe.id}/photos/upload`}
        label="Add photos"
        room={room}
        problem={asPhotoProblem((await searchParams).problem)}
      />
      <PhotoList photos={photos} title={recipe.title} />
      {canAddPerson && (
        <p className={page.quiet}>
          <CurrentLink href={`/people/${recipe.personId}/photo`} className={styles.back}>
            <span>
              Add a photo of <bdi>{recipe.personName}</bdi>
            </span>
          </CurrentLink>
        </p>
      )}
    </BookPage>
  );
}
