import { z } from "zod";
import { isSeen, long, orNull, short } from "#lib/validation/text.ts";

/** What may be said about a person, whether they are added with a recipe or changed later. */
export const personFields = {
  name: short(60).refine(isSeen, "Enter their name."),
  arabicName: short(60).transform(orNull),
  relation: short(100).transform(orNull),
  story: long(5_000),
};

export const personForm = z.object(personFields);

/** The form as someone typed it. */
export type TypedPerson = Record<keyof typeof personFields, string>;
export type PersonProblems = Partial<TypedPerson>;
