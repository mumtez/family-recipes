"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { canDeleteComment, canEditComment, canSeeMeals } from "#lib/permissions.ts";
import { addMealComment, deleteMealComment, editMealComment, findMealCommentAuthor } from "#lib/queries/meal-comments.ts";
import { currentViewer } from "#lib/session.ts";
import { commentChoice, commentText } from "#lib/validation/comment.ts";
import { mealChoice } from "#lib/validation/meal.ts";
import {
  problems,
  takeTurn,
  typedText,
  type RemoveState,
  type WriteState,
} from "../../../(book)/recipes/[id]/comments/writing.ts";

export async function writeMealComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  const typed = typedText(formData);
  if (!canSeeMeals(viewer)) return { text: typed, problem: problems.signedOut };

  const fields = Object.fromEntries(formData);
  const { mealId } = mealChoice.safeParse(fields).data ?? notFound();
  const form = commentText.safeParse(fields);
  if (!form.success) return { text: typed, problem: form.error.issues[0]?.message };
  if (!(await takeTurn(viewer.id))) return { text: typed, problem: problems.slowed };

  if (!(await addMealComment(mealId, viewer.id, form.data.text))) notFound();
  refresh();
  return { done: "Your comment is added." };
}

export async function changeMealComment(_previous: WriteState, formData: FormData): Promise<WriteState> {
  const viewer = await currentViewer();
  const typed = typedText(formData);
  if (!canSeeMeals(viewer)) return { text: typed, problem: problems.signedOut };

  const fields = Object.fromEntries(formData);
  const { commentId } = commentChoice.safeParse(fields).data ?? notFound();
  const authorId = (await findMealCommentAuthor(commentId)) ?? notFound();
  if (!canEditComment(viewer, authorId)) notFound();
  const form = commentText.safeParse(fields);
  if (!form.success) return { text: typed, problem: form.error.issues[0]?.message };
  if (!(await takeTurn(viewer.id))) return { text: typed, problem: problems.slowed };

  if (!(await editMealComment(commentId, form.data.text))) notFound();
  refresh();
  return { done: "Your comment is saved." };
}

export async function removeMealComment(_previous: RemoveState, formData: FormData): Promise<RemoveState> {
  const viewer = await currentViewer();
  if (!canSeeMeals(viewer)) return { problem: problems.signedOutBefore };

  const { commentId } = commentChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const authorId = (await findMealCommentAuthor(commentId)) ?? notFound();
  if (!canDeleteComment(viewer, authorId)) notFound();

  await deleteMealComment(commentId);
  refresh();
  return { done: "The comment is deleted." };
}
