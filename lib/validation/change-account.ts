import { z } from "zod";
import { roles } from "#lib/permissions.ts";
import { rowId } from "#lib/validation/fields.ts";

export const roleForm = z.object({ accountId: rowId, role: z.enum(roles, "Choose a role.") });

export const accessForm = z.object({
  accountId: rowId,
  disabled: z.enum(["yes", "no"]).transform((value) => value === "yes"),
});

export const resetLinkForm = z.object({ accountId: rowId });
