import { addressId } from "#lib/address-id.ts";
import { canSeeEveryPerson, visibleRecipeStatuses, type Viewer } from "#lib/permissions.ts";
import { readPhotoFile } from "#lib/photo-files.ts";
import { photoSizes } from "#lib/photo-rules.ts";
import { findPerson } from "#lib/queries/people.ts";
import { findPhoto, type PhotoOwner } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";

/** A photo is seen by whoever may see what it is for. */
async function maySee(viewer: Viewer | undefined, owner: PhotoOwner): Promise<boolean> {
  const found =
    "recipeId" in owner
      ? await findRecipe(owner.recipeId, visibleRecipeStatuses(viewer))
      : await findPerson(owner.personId, { everyone: canSeeEveryPerson(viewer) });
  return found !== undefined;
}

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request, { params }: RouteContext<"/photos/[id]/[size]">) {
  const { id, size: sizeText } = await params;
  const photoId = addressId(id);
  const size = photoSizes.find((each) => String(each) === sizeText);
  const photo = photoId !== undefined && size !== undefined ? await findPhoto(photoId) : undefined;
  if (!photo || !photoId || !size) return notFound();

  const isForVisitors = await maySee(undefined, photo.owner);
  if (!isForVisitors && !(await maySee(await currentViewer(), photo.owner))) return notFound();

  // What visitors may see stays a while in the browser that asked, and nowhere in between. Anything
  // else is not kept at all, because someone else may use the same browser after signing out.
  // The picture at an address never changes.
  const headers = {
    "Cache-Control": isForVisitors ? "private, max-age=600" : "private, no-store",
    ETag: `"photo-${photoId}-${size}"`,
  };
  if (request.headers.get("If-None-Match") === headers.ETag) return new Response(null, { status: 304, headers });
  const file = await readPhotoFile(photo.fileName, size);
  if (!file) return notFound();
  return new Response(new Uint8Array(file), {
    headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}
