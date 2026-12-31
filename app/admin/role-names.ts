import type { Role } from "#lib/permissions.ts";

export const roleNames: Record<Role, string> = {
  member: "Member",
  contributor: "Contributor",
  admin: "Admin",
};
