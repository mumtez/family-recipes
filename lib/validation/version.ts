import { z } from "zod";
import { rowId } from "./fields.ts";

/** The version to bring back, and the newest one when the page was opened. */
export const versionChoice = z.object({ recipeId: rowId, version: rowId, newest: rowId });
