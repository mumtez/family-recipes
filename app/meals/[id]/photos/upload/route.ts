import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { refuseOtherSites } from "#lib/origin.ts";
import { canChangeMeal } from "#lib/permissions.ts";
import { addMealPhoto } from "#lib/queries/meal-photos.ts";
import { findMeal } from "#lib/queries/meals.ts";
import { currentViewer } from "#lib/session.ts";
import { answerUpload, receiveUpload } from "../../../../(book)/photos/receive-upload.ts";

export async function POST(request: Request, { params }: RouteContext<"/meals/[id]/photos/upload">) {
  // proxy.ts leaves this address out.
  const refusal = refuseOtherSites(request.headers);
  if (refusal) return refusal;
  const viewer = await currentViewer();
  const id = addressId((await params).id) ?? notFound();
  const page = `/meals/${id}/photos`;
  if (!viewer) return answerUpload(request, "signed-out", page);
  const meal = await findMeal(id);
  if (!meal || !canChangeMeal(viewer, meal)) notFound();

  const result = await receiveUpload(request, viewer.id, (photo) => addMealPhoto(id, photo));
  if (result === "not found") notFound();
  return answerUpload(request, result, page);
}
