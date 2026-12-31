import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";

/** The form that removes a rating sends "none". */
export const ratingForm = z.object({
  recipeId: rowId,
  stars: z.enum(["1", "2", "3", "4", "5", "none"]).transform((stars) => (stars === "none" ? null : Number(stars))),
});
