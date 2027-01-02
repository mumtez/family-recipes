"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canComment, canDeleteComment, canEditComment, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addComment, deleteComment, editComment, findCommentAuthor } from "#lib/queries/comments.ts";
import { currentViewer } from "#lib/session.ts";
import { commentChoice, commentText, recipeChoice } from "#lib/validation/comment.ts";
import { problems, takeTurn, typedText, type RemoveState, type WriteState } from "./writing.ts";

export async function writeComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  const typed = typedText(formData);
  if (!canComment(viewer)) return { text: typed, problem: problems.signedOut };

  const fields = Object.fromEntries(formData);
  const { recipeId } = recipeChoice.safeParse(fields).data ?? notFound();
  const form = commentText.safeParse(fields);
  if (!form.success) return { text: typed, problem: form.error.issues[0]?.message };
  if (!(await takeTurn(viewer.id))) return { text: typed, problem: problems.slowed };

  const isAdded = await addComment(recipeId, visibleRecipeStatuses(viewer), viewer.id, form.data.text);
  if (!isAdded) notFound();
  refresh();
  return { done: "Your comment is added." };
}

export async function changeComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  const typed = typedText(formData);
  if (!canComment(viewer)) return { text: typed, problem: problems.signedOut };

  const fields = Object.fromEntries(formData);
  const { commentId } = commentChoice.safeParse(fields).data ?? notFound();
  const authorId = (await findCommentAuthor(commentId)) ?? notFound();
  if (!canEditComment(viewer, authorId)) notFound();
  const form = commentText.safeParse(fields);
  if (!form.success) return { text: typed, problem: form.error.issues[0]?.message };
  if (!(await takeTurn(viewer.id))) return { text: typed, problem: problems.slowed };

  if (!(await editComment(commentId, form.data.text))) notFound();
  refresh();
  return { done: "Your comment is saved." };
}

export async function removeComment(_previous: RemoveState, formData: FormData): Promise<RemoveState> {
  const viewer = await currentViewer();
  if (!canComment(viewer)) return { problem: problems.signedOutBefore };

  const { commentId } = commentChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const authorId = (await findCommentAuthor(commentId)) ?? notFound();
  if (!canDeleteComment(viewer, authorId)) notFound();

  await deleteComment(commentId);
  refresh();
  return { done: "The comment is deleted." };
}
