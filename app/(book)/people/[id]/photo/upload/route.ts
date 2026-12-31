import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { refuseOtherSites } from "#lib/origin.ts";
import { setPersonPhoto } from "#lib/queries/photos.ts";
import { currentViewer } from "#lib/session.ts";
import { answerUpload, receiveUpload } from "../../../../photos/receive-upload.ts";
import { openPersonPhoto } from "../open-person-photo.ts";

export async function POST(request: Request, { params }: RouteContext<"/people/[id]/photo/upload">) {
  // proxy.ts leaves this address out.
  const refusal = refuseOtherSites(request.headers);
  if (refusal) return refusal;
  const viewer = await currentViewer();
  const id = addressId((await params).id) ?? notFound();
  const page = `/people/${id}/photo`;
  if (!viewer) return answerUpload(request, "signed-out", page);
  const { canChange, mayChange } = (await openPersonPhoto(viewer, id)) ?? notFound();

  const result = canChange
    ? await receiveUpload(request, viewer.id, (photo) => setPersonPhoto(id, photo, viewer.id, mayChange))
    : "taken";
  if (result === "not found") notFound();
  // The page with the form is no longer theirs to open.
  return answerUpload(request, result, result === "taken" ? `/people/${id}` : page);
}
