import { z } from "zod";
import { roles } from "#lib/permissions.ts";

// Up to nine digits always fits a PostgreSQL integer.
const accountId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);

export const roleForm = z.object({ accountId, role: z.enum(roles, "Choose a role.") });

export const accessForm = z.object({
  accountId,
  disabled: z.enum(["yes", "no"]).transform((value) => value === "yes"),
});

export const resetLinkForm = z.object({ accountId });
