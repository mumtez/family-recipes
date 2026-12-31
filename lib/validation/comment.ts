import { z } from "zod";
import { addressId } from "#lib/address-id.ts";

const LONGEST = 1000;
// Room for 1,000 of the longest emoji, but not for one letter with endless marks on it.
// The database has the same limit.
const LONGEST_STORED = 20_000;

// What a reader sees as one character can be many to a computer, above all emoji and Arabic marks.
const readers = new Intl.Segmenter("en", { granularity: "grapheme" });

function isShortEnough(text: string) {
  return text.length <= LONGEST_STORED && [...readers.segment(text)].length <= LONGEST;
}

const text = z
  .string("Write something first.")
  // Browsers send line breaks as \r\n, and PostgreSQL cannot store a null character.
  .transform((typed) => typed.replaceAll("\0", "").replaceAll("\r\n", "\n").trim())
  // Something other than spaces, control characters and invisible marks.
  .refine((typed) => /[^\p{Z}\p{Cc}\p{Cf}]/u.test(typed), "Write something first.")
  .refine(isShortEnough, "Use at most 1,000 characters.");

const id = z.string().transform(addressId).pipe(z.number());

// Apart from the text, because a wrong number is "not found" and a wrong text can be mended.
export const commentText = z.object({ text });
export const recipeChoice = z.object({ recipeId: id });
export const commentChoice = z.object({ commentId: id });
