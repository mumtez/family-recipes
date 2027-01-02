import { z } from "zod";
import { rowId } from "#lib/validation/fields.ts";

export const featureRequestChoice = z.object({ requestId: rowId });

/** Says which of the two it should be, so that pressing twice, or in two tabs, does not undo it. */
export const featureRequestState = featureRequestChoice.extend({ isDone: z.enum(["yes", "no"]) });
