import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { refuseOtherSites } from "#lib/origin.ts";
import { setPersonPhoto } from "#lib/queries/photos.ts";
import { currentViewer } from "#lib/session.ts";
import { answerUpload, receiveUpload } from "../../../../photos/receive-upload.ts";
import { findChangeablePerson } from "../find-changeable-person.ts";

export async function POST(request: Request, { params }: RouteContext<"/people/[id]/photo/upload">) {
  // proxy.ts leaves this address out.
  const refusal = refuseOtherSites(request.headers);
  if (refusal) return refusal;
  const viewer = await currentViewer();
  const id = addressId((await params).id) ?? notFound();
  const page = `/people/${id}/photo`;
  if (!viewer) return answerUpload(request, "signed-out", page);
  if (!(await findChangeablePerson(viewer, id))) notFound();

  const result = await receiveUpload(request, viewer.id, (photo) => setPersonPhoto(id, photo));
  if (result === "not found") notFound();
  return answerUpload(request, result, page);
}
