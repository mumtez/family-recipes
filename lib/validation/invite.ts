import { z } from "zod";
import { invitedRoles } from "#lib/permissions.ts";
import { email } from "./fields.ts";
import { displayName } from "./new-account.ts";

export const inviteForm = z.object({
  displayName,
  email,
  role: z.enum(invitedRoles, "Choose what they can do."),
});
