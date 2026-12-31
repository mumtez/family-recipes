import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";
import { isSeen, long, orNull, short } from "#lib/validation/text.ts";

/** What may be said about a person, whether they are added with a recipe or changed later. */
export const personFields = {
  name: short(60).refine(isSeen, "Enter their name."),
  arabicName: short(60).transform(orNull),
  relation: short(100).transform(orNull),
  story: long(5_000),
};

export const personForm = z.object(personFields);

// Apart from the text, because a wrong number is "not found" and a wrong text can be mended.
export const personChoice = z.object({ personId: rowId });
/** The person to change, and the version that was on the screen. */
export const personVersion = z.object({ personId: rowId, version: rowId });

/** The form as someone typed it. */
export type TypedPerson = Record<keyof typeof personFields, string>;
export type PersonProblems = Partial<TypedPerson>;
