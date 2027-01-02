import { takeAttempt } from "#lib/rate-limit.ts";

// What the comments of recipes and those of meals have in common.

/** `text` is what was typed, given back only when it was not saved. */
export type WriteState = { text?: string; problem?: string | undefined; done?: string };
export type RemoveState = { problem?: string; done?: string };

export const problems = {
  // Not a 404: a session can end while someone writes, and the open page still has their words.
  // It is the same for every comment, so it gives nothing away.
  signedOut: "You are signed out. Copy what you wrote, sign in and send it again.",
  signedOutBefore: "You are signed out. Sign in and try again.",
  slowed: "That is a lot of comments at once. Wait 10 minutes, then try again.",
};

export function typedText(formData: FormData): string {
  const typed = formData.get("text");
  return typeof typed === "string" ? typed : "";
}

/** Plenty for a lively chat. Edits count too, or they would be a way around it. */
export function takeTurn(accountId: number) {
  return takeAttempt([{ key: `comments of ${accountId}`, attempts: 30, minutes: 10 }]);
}

export type WriteAction = (previous: WriteState, formData: FormData) => Promise<WriteState>;
export type RemoveAction = (previous: RemoveState, formData: FormData) => Promise<RemoveState>;

/** What a new comment is on, as the hidden field that says so. */
export type CommentPlace = { name: "recipeId" | "mealId"; value: number };
