import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";

/** Says what it should become, not "the other way", so sending it twice is harmless. */
export const favoriteForm = z.object({
  recipeId: rowId,
  favorite: z.enum(["yes", "no"]).transform((value) => value === "yes"),
});
