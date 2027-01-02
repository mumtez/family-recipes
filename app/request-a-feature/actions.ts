"use server";

import { canRequestFeatures } from "#lib/permissions.ts";
import { addFeatureRequest } from "#lib/queries/feature-requests.ts";
import { takeAttempt } from "#lib/rate-limit.ts";
import { currentViewer } from "#lib/session.ts";
import { commentText } from "#lib/validation/comment.ts";

/** `text` is what was typed, given back only when it was not sent. */
export type RequestState = { text?: string; problem?: string | undefined; done?: string };

export async function sendRequest(_previous: RequestState, formData: FormData): Promise<RequestState> {
  const viewer = await currentViewer();
  const typed = formData.get("text");
  const text = typeof typed === "string" ? typed : "";
  // Not a 404: a session can end while someone writes, and the open page still has their words.
  if (!canRequestFeatures(viewer)) {
    return { text, problem: "You are signed out. Copy what you wrote, sign in and send it again." };
  }

  const form = commentText.safeParse({ text });
  if (!form.success) return { text, problem: form.error.issues[0]?.message };
  if (!(await takeAttempt([{ key: `feature requests of ${viewer.id}`, attempts: 10, minutes: 60 }]))) {
    return { text, problem: "That is a lot of requests at once. Wait an hour, then try again." };
  }

  await addFeatureRequest(viewer.id, form.data.text);
  return { done: "Your request is sent. Thank you." };
}
