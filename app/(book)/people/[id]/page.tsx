import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canSeeEveryPerson, visibleRecipeStatuses } from "#lib/permissions.ts";
import { photoProblems } from "#lib/photo-rules.ts";
import { findPerson } from "#lib/queries/people.ts";
import { findPersonPhoto } from "#lib/queries/photos.ts";
import { listRecipesFrom } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { BookPage } from "../../book-page.tsx";
import page from "../../book-page.module.css";
import { CurrentLink } from "../../current-link.tsx";
import { PhotoFigure } from "../../photos/photo-figure.tsx";
import photoStyles from "../../photos/photos.module.css";
import { RecipeLine } from "../../recipe-line.tsx";
import { ChangeLink } from "./change-link.tsx";
import { openPersonPhoto } from "./photo/open-person-photo.ts";

// Cached for one request, because the page and its title both need the person.
const loadPerson = cache(async (id: string) => {
  const personId = addressId(id) ?? notFound();
  return (await findPerson(personId, { everyone: canSeeEveryPerson(await currentViewer()) })) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/people/[id]">): Promise<Metadata> {
  const { name } = await loadPerson((await params).id);
  return { title: name };
}

export default async function PersonPage({ params, searchParams }: PageProps<"/people/[id]">) {
  const person = await loadPerson((await params).id);
  const photo = await findPersonPhoto(person.id);
  const canChangePhoto = (await openPersonPhoto(await currentViewer(), person.id))?.canChange;
  const recipes = await listRecipesFrom(person.id, visibleRecipeStatuses(await currentViewer()));

  return (
    <BookPage title={person.name} arabicTitle={person.arabicName}>
      {person.relation && (
        <p className={page.quiet} dir="auto">
          {person.relation}
        </p>
      )}
      {(await searchParams).problem === "taken" && (
        <p role="alert" className={photoStyles.problem}>
          {photoProblems.taken}
        </p>
      )}
      {canChangePhoto && (
        <p>
          <CurrentLink href={`/people/${person.id}/photo`} className={photoStyles.back}>
            {photo ? "Change photo" : "Add a photo"}
          </CurrentLink>
        </p>
      )}
      {photo && <PhotoFigure photo={photo} name={person.name} />}
      {person.story && (
        <p className={page.story} dir="auto">
          {person.story}
        </p>
      )}
      <ChangeLink personId={person.id} />

      <h2>
        <bdi>{person.name}</bdi>’s recipes
      </h2>
      {recipes.length === 0 ? (
        <p className={page.quiet}>No recipes yet.</p>
      ) : (
        <ul>
          {recipes.map((recipe) => (
            <li key={recipe.id}>
              <RecipeLine recipe={recipe} detail={recipe.description} />
            </li>
          ))}
        </ul>
      )}
    </BookPage>
  );
}
