"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canComment, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addComment } from "#lib/queries/comments.ts";
import { currentViewer } from "#lib/session.ts";
import { commentText, recipeOfComment } from "#lib/validation/comment.ts";

/** `text` is what was typed, given back only when it was not saved. */
export type WriteState = { text?: string; problem?: string | undefined; done?: string };

// Not a 404: a session can end while someone writes, and the open page still has their words.
// It is the same for every recipe and comment, so it gives nothing away.
const signedOut = "You are signed out. Copy what you wrote, sign in and send it again.";

function typedText(formData: FormData): string {
  const typed = formData.get("text");
  return typeof typed === "string" ? typed : "";
}

export async function writeComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  const typed = typedText(formData);
  if (!canComment(viewer)) return { text: typed, problem: signedOut };

  const fields = Object.fromEntries(formData);
  const { recipeId } = recipeOfComment.safeParse(fields).data ?? notFound();
  const form = commentText.safeParse(fields);
  if (!form.success) return { text: typed, problem: form.error.issues[0]?.message };

  const isAdded = await addComment(recipeId, visibleRecipeStatuses(viewer), viewer.id, form.data.text);
  if (!isAdded) notFound();
  refresh();
  return { done: "Your comment is added." };
}
