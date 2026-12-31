import { z } from "zod";
import { addressId } from "#lib/address-id.ts";
import { categories } from "#lib/categories.ts";
import type { RecipeText } from "#lib/queries/recipes.ts";

/** The fields of the recipe form, in the order of the page. The names starting with "new" are for a new person. */
export const recipeFields = [
  "title",
  "arabicTitle",
  "person",
  "newName",
  "newArabicName",
  "newRelation",
  "newStory",
  "category",
  "description",
  "servings",
  "prepMinutes",
  "cookMinutes",
  "ingredients",
  "steps",
  "notes",
] as const;
export type RecipeField = (typeof recipeFields)[number];

/** The form as someone typed it. */
export type TypedRecipe = Record<RecipeField, string>;
export type RecipeProblems = Partial<Record<RecipeField, string>>;

/** What the person field holds for someone who is not on the site yet. */
export const someoneNew = "new";
export const unknownPerson = "Choose who it is from.";

// The whole form has to stay well under the 1 MB that Next accepts, or it would answer with an
// error page and lose what was typed.
const LINES_MAX = 100;

const count = (number: number) => number.toLocaleString("en");
/** Something a reader can see, and not only spaces or characters that steer the layout. */
const isSeen = (text: string) => /[^\p{C}\p{Z}\s]/u.test(text);
export const orNull = (text: string) => (isSeen(text) ? text : null);
/** PostgreSQL text cannot hold a null character, and no recipe needs the other ones. */
const withoutControls = (text: string) => text.replace(/[^\P{Cc}\t\n]/gu, "");
const oneLine = (text: string) => withoutControls(text).replace(/\s+/g, " ").trim();

export const short = (longest: number) =>
  z.string().transform(oneLine).pipe(z.string().max(longest, `Use at most ${count(longest)} characters.`));

const long = (longest: number) =>
  z
    .string()
    .transform((text) => withoutControls(text).trim())
    .pipe(z.string().max(longest, `Use at most ${count(longest)} characters.`))
    .transform(orNull);

// Pasted lists often bring "1." or "•" along, and the page numbers the steps itself. An amount
// is left alone: "1.5 cups", "1-2 onions", "1-inch piece".
const listMark = /^(?:\s*(?:[\d٠-٩]{1,2}(?:[.)](?![\d٠-٩])|\s?[-–]\s+(?![\s\d٠-٩]))|•|[-–*]\s))+\s*/;

/** One entry on each line. `missing` is the problem when there are none, if there must be some. */
const lines = (longest: number, missing: string | undefined) =>
  z
    .string()
    .transform((text) =>
      text
        .split(/\r\n?|[\n\u2028\u2029]/)
        .map((line) => oneLine(line).replace(listMark, ""))
        .filter(isSeen),
    )
    .superRefine((entries, context) => {
      const tooLong = entries.findIndex((line) => line.length > longest);
      const problem =
        (entries.length === 0 && missing) ||
        (entries.length > LINES_MAX && `Use at most ${LINES_MAX} lines.`) ||
        (tooLong !== -1 &&
          `Line ${tooLong + 1} is too long. Use at most ${count(longest)} characters in a line.`);
      if (problem) context.addIssue({ code: "custom", message: problem });
    });

/** A whole number, in European or Arabic digits, or nothing. */
const wholeNumber = (least: number, most: number, problem: string) =>
  z
    .string()
    .transform((text) => text.trim().replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))))
    .pipe(z.string().regex(/^\d{0,9}$/, problem))
    .transform((digits) => (digits === "" ? null : Number(digits)))
    .refine((number) => number === null || (number >= least && number <= most), problem);

const minutes = wholeNumber(0, 43_200, "Use a whole number of minutes, up to 43,200 (30 days).");

const recipeForm = (status: RecipeText["status"]) =>
  z.object({
    title: short(120).refine(isSeen, "Enter a title."),
    arabicTitle: short(120).transform(orNull),
    category: z
      .enum(["", ...categories], "Choose a category from the list.")
      .transform((category) => category || null),
    description: long(5_000),
    servings: wholeNumber(1, 500, "Use a whole number from 1 to 500."),
    prepMinutes: minutes,
    cookMinutes: minutes,
    ingredients: lines(200, status === "published" ? "Add the ingredients, or save this as a draft." : undefined),
    steps: lines(1_000, status === "published" ? "Add the method, or save this as a draft." : undefined),
    notes: long(5_000),
  });

const personForm = z.object({
  person: z
    .string()
    .transform(addressId)
    .refine((id) => id !== undefined, unknownPerson),
});

const newPersonForm = z.object({
  newName: short(60).refine(isSeen, "Enter their name."),
  newArabicName: short(60).transform(orNull),
  newRelation: short(100).transform(orNull),
  newStory: long(5_000),
});

/** The recipe to save, or every problem with what was typed, each with its field. */
export function checkRecipe(
  typed: TypedRecipe,
  status: RecipeText["status"],
): { recipe: RecipeText } | { problems: RecipeProblems } {
  const text = recipeForm(status).safeParse(typed);
  const from =
    typed.person === someoneNew
      ? newPersonForm
          .transform(({ newName, newArabicName, newRelation, newStory }) => ({
            newPerson: { name: newName, arabicName: newArabicName, relation: newRelation, story: newStory },
          }))
          .safeParse(typed)
      : personForm.transform(({ person }) => ({ personId: Number(person) })).safeParse(typed);
  if (text.success && from.success) return { recipe: { ...text.data, from: from.data, status } };

  const problems: RecipeProblems = {};
  for (const { path, message } of [...(text.error?.issues ?? []), ...(from.error?.issues ?? [])]) {
    problems[path[0] as RecipeField] ??= message;
  }
  return { problems };
}
