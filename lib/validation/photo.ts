import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";
import { orNull, short } from "#lib/validation/recipe.ts";

export const photoChoice = z.object({ photoId: rowId });
export const photoMove = z.object({ photoId: rowId, move: z.enum(["main", "earlier", "later"]) });
// Apart from the choice, because a wrong number is "not found" and a wrong caption can be mended.
export const photoCaption = z.object({ caption: short(200).transform(orNull) });
export const personChoice = z.object({ personId: rowId });
