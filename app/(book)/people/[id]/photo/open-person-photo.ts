import { canChangePersonPhoto, canSeeEveryPerson, type Viewer } from "#lib/permissions.ts";
import { findPerson } from "#lib/queries/people.ts";
import { findPersonPhoto, type PersonPhoto } from "#lib/queries/photos.ts";
import { hasEnteredRecipeFrom } from "#lib/queries/recipes.ts";

/**
 * A person, their photo, and whether the viewer may change it now. `mayChange` is for asking again
 * during the change. Undefined for someone who could not even give a person without a photo one.
 */
export async function openPersonPhoto(viewer: Viewer | undefined, id: number) {
  const hasEntered = viewer !== undefined && (await hasEnteredRecipeFrom(viewer.id, id));
  const mayChange = (photo: PersonPhoto | undefined) => canChangePersonPhoto(viewer, hasEntered, photo);
  if (!mayChange(undefined)) return undefined;
  const person = await findPerson(id, { everyone: canSeeEveryPerson(viewer) });
  if (!person) return undefined;
  const photo = await findPersonPhoto(id);
  return { person, photo, mayChange, canChange: mayChange(photo) };
}
