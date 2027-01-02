import { z } from "zod";
import { addressId } from "#lib/address-id.ts";
import { categories } from "#lib/categories.ts";
import type { RecipeText } from "#lib/queries/recipes.ts";
import { linkLine, mostLinks, readLink } from "#lib/recipe-links.ts";
import { rowId } from "#lib/validation/fields.ts";
import { personFields } from "#lib/validation/person.ts";
import { count, isSeen, long, oneLine, orNull, short } from "#lib/validation/text.ts";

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
  "links",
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

// Pasted lists often bring "1." or "•" along, and the page numbers the steps itself. An amount
// is left alone: "1.5 cups", "1-2 onions", "1-inch piece".
const listMark = /^(?:\s*(?:[\d٠-٩]{1,2}(?:[.)](?![\d٠-٩])|\s?[-–]\s+(?![\s\d٠-٩]))|•|[-–*]\s))+\s*/;

const entriesIn = (text: string) =>
  text
    .split(/\r\n?|[\n\u2028\u2029]/)
    .map((line) => oneLine(line).replace(listMark, ""))
    .filter(isSeen);

/** One entry on each line. `missing` is the problem when there are none, if there must be some. */
const lines = (longest: number, missing: string | undefined) =>
  z
    .string()
    .transform(entriesIn)
    .superRefine((entries, context) => {
      const tooLong = entries.findIndex((line) => line.length > longest);
      const problem =
        (entries.length === 0 && missing) ||
        (entries.length > LINES_MAX && `Use at most ${LINES_MAX} lines.`) ||
        (tooLong !== -1 &&
          `Line ${tooLong + 1} is too long. Use at most ${count(longest)} characters in a line.`);
      if (problem) context.addIssue({ code: "custom", message: problem });
    });

/** One link on each line, as readLink() reads them. */
const links = z.string().transform((text, context) => {
  const found = entriesIn(text).map(readLink);
  const wrong = found.findIndex((link) => "problem" in link);
  const problem =
    found.length > mostLinks
      ? `Use at most ${mostLinks} links.`
      : found.flatMap((link) => ("problem" in link ? [`Line ${wrong + 1} ${link.problem}.`] : []))[0];
  if (problem) context.addIssue({ code: "custom", message: problem });
  return found.flatMap((link) => ("url" in link ? [linkLine(link)] : []));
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
    links,
    servings: wholeNumber(1, 500, "Use a whole number from 1 to 500."),
    prepMinutes: minutes,
    cookMinutes: minutes,
    ingredients: lines(200, status === "published" ? "Add the ingredients, or save this as a draft." : undefined),
    steps: lines(1_000, status === "published" ? "Add the method, or save this as a draft." : undefined),
    notes: long(5_000),
  });

const knownPersonForm = z.object({
  person: z
    .string()
    .transform(addressId)
    .refine((id) => id !== undefined, unknownPerson),
});

const newPersonForm = z.object({
  newName: personFields.name,
  newArabicName: personFields.arabicName,
  newRelation: personFields.relation,
  newStory: personFields.story,
});

/** The recipe to change, and the version that was on the screen. */
export const recipeVersion = z.object({ recipeId: rowId, version: rowId });

/** The status that the pressed button names. */
export const statusChoice = z.object({ status: z.enum(["draft", "published"]) });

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
      : knownPersonForm.transform(({ person }) => ({ personId: Number(person) })).safeParse(typed);
  if (text.success && from.success) return { recipe: { ...text.data, from: from.data, status } };

  const problems: RecipeProblems = {};
  for (const { path, message } of [...(text.error?.issues ?? []), ...(from.error?.issues ?? [])]) {
    problems[path[0] as RecipeField] ??= message;
  }
  return { problems };
}
