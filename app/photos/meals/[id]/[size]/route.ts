import { addressId } from "#lib/address-id.ts";
import { canSeeMeals } from "#lib/permissions.ts";
import { findMealPhoto } from "#lib/queries/meal-photos.ts";
import { currentViewer } from "#lib/session.ts";
import { asPhotoSize, notFound, sendPhoto } from "../../../send-photo.ts";

export async function GET(request: Request, { params }: RouteContext<"/photos/meals/[id]/[size]">) {
  if (!canSeeMeals(await currentViewer())) return notFound();
  const { id, size: sizeText } = await params;
  const photoId = addressId(id);
  const size = asPhotoSize(sizeText);
  const photo = photoId !== undefined ? await findMealPhoto(photoId) : undefined;
  if (!photo || !size) return notFound();
  return sendPhoto(request, { name: `meal-photo-${photoId}`, fileName: photo.fileName, size, isForVisitors: false });
}
