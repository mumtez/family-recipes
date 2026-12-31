"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canComment, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addComment } from "#lib/queries/comments.ts";
import { currentViewer } from "#lib/session.ts";
import { newCommentForm } from "#lib/validation/comment.ts";

export type WriteState = { text?: string; problem?: string; done?: string };

export async function writeComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  if (!canComment(viewer)) notFound();
  const form = newCommentForm.safeParse(Object.fromEntries(formData));
  if (!form.success) notFound();
  if (!(await addComment(form.data.recipeId, visibleRecipeStatuses(viewer), viewer.id, form.data.text))) notFound();
  refresh();
  return { done: "Your comment is added." };
}
