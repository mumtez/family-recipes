"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canManageFeatureRequests } from "#lib/permissions.ts";
import { deleteFeatureRequest, setFeatureRequestDone } from "#lib/queries/feature-requests.ts";
import { featureRequestChoice, featureRequestState } from "#lib/validation/feature-request.ts";
import { requireAdmin } from "../gate.ts";

export type ChangeState = { problem?: string; done?: string };

export async function markRequest(_previous: ChangeState, formData: FormData): Promise<ChangeState> {
  await requireAdmin(canManageFeatureRequests);
  const { requestId, isDone } = featureRequestState.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const isChanged = await setFeatureRequestDone(requestId, isDone === "yes");
  refresh();
  if (!isChanged) return { problem: "That request was deleted." };
  return { done: isDone === "yes" ? "The request is marked as done." : "The request is open again." };
}

export async function removeRequest(_previous: ChangeState, formData: FormData): Promise<ChangeState> {
  await requireAdmin(canManageFeatureRequests);
  const { requestId } = featureRequestChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  await deleteFeatureRequest(requestId);
  refresh();
  return { done: "The request is deleted." };
}
