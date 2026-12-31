import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { refuseOtherSites } from "#lib/origin.ts";
import { canChangePhotos, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addRecipePhoto } from "#lib/queries/photos.ts";
import { findRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { answerUpload, receiveUpload } from "../../../../photos/receive-upload.ts";

export async function POST(request: Request, { params }: RouteContext<"/recipes/[id]/photos/upload">) {
  // proxy.ts leaves this address out.
  const refusal = refuseOtherSites(request.headers);
  if (refusal) return refusal;
  const viewer = await currentViewer();
  const id = addressId((await params).id) ?? notFound();
  const page = `/recipes/${id}/photos`;
  if (!viewer) return answerUpload(request, "signed-out", page);
  const seen = visibleRecipeStatuses(viewer);
  const recipe = await findRecipe(id, seen);
  if (!recipe || !canChangePhotos(viewer, recipe)) notFound();

  const result = await receiveUpload(request, viewer.id, (photo) => addRecipePhoto(id, photo, seen));
  if (result === "not found") notFound();
  return answerUpload(request, result, page);
}
