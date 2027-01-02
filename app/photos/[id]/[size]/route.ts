import { addressId } from "#lib/address-id.ts";
import { canSeeEveryPerson, visibleRecipeStatuses, type Viewer } from "#lib/permissions.ts";
import { findPerson } from "#lib/queries/people.ts";
import { findPhoto, type PhotoOwner } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { asPhotoSize, notFound, sendPhoto } from "../../send-photo.ts";

/** A photo is seen by whoever may see what it is for. */
async function maySee(viewer: Viewer | undefined, owner: PhotoOwner): Promise<boolean> {
  const found =
    "recipeId" in owner
      ? await findRecipe(owner.recipeId, visibleRecipeStatuses(viewer))
      : await findPerson(owner.personId, { everyone: canSeeEveryPerson(viewer) });
  return found !== undefined;
}

export async function GET(request: Request, { params }: RouteContext<"/photos/[id]/[size]">) {
  const { id, size: sizeText } = await params;
  const photoId = addressId(id);
  const size = asPhotoSize(sizeText);
  const photo = photoId !== undefined && size !== undefined ? await findPhoto(photoId) : undefined;
  if (!photo || !photoId || !size) return notFound();

  const isForVisitors = await maySee(undefined, photo.owner);
  if (!isForVisitors && !(await maySee(await currentViewer(), photo.owner))) return notFound();
  return sendPhoto(request, { name: `photo-${photoId}`, fileName: photo.fileName, size, isForVisitors });
}
