import { canChangePersonPhoto, canSeeEveryPerson, type Viewer } from "#lib/permissions.ts";
import { findPerson } from "#lib/queries/people.ts";
import { hasEnteredRecipeFrom } from "#lib/queries/photos.ts";

/** The person, if there is one and the viewer may change their photo. */
export async function findChangeablePerson(viewer: Viewer | undefined, id: number) {
  if (!viewer || !canChangePersonPhoto(viewer, await hasEnteredRecipeFrom(viewer.id, id))) return undefined;
  return findPerson(id, { everyone: canSeeEveryPerson(viewer) });
}
