"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canComment, canDeleteComment, canEditComment, visibleRecipeStatuses } from "#lib/permissions.ts";
import { addComment, deleteComment, editComment, findCommentAuthor } from "#lib/queries/comments.ts";
import { takeAttempt } from "#lib/rate-limit.ts";
import { currentViewer } from "#lib/session.ts";
import { commentChoice, commentText, recipeChoice } from "#lib/validation/comment.ts";

/** `text` is what was typed, given back only when it was not saved. */
export type WriteState = { text?: string; problem?: string | undefined; done?: string };
export type RemoveState = { problem?: string; done?: string };

const problems = {
  // Not a 404: a session can end while someone writes, and the open page still has their words.
  // It is the same for every recipe and comment, so it gives nothing away.
  signedOut: "You are signed out. Copy what you wrote, sign in and send it again.",
  slowed: "That is a lot of comments at once. Wait 10 minutes, then try again.",
};

function typedText(formData: FormData): string {
  const typed = formData.get("text");
  return typeof typed === "string" ? typed : "";
}

/** Plenty for a lively chat. Edits count too, or they would be a way around it. */
function takeTurn(accountId: number) {
  return takeAttempt([{ key: `comments of ${accountId}`, attempts: 30, minutes: 10 }]);
}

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
  if (!canComment(viewer)) return { problem: "You are signed out. Sign in and try again." };

  const { commentId } = commentChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const authorId = (await findCommentAuthor(commentId)) ?? notFound();
  if (!canDeleteComment(viewer, authorId)) notFound();

  await deleteComment(commentId);
  refresh();
  return { done: "The comment is deleted." };
}
