import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";

/** Which recipe to delete, or to bring back. */
export const trashForm = z.object({ recipeId: rowId });
