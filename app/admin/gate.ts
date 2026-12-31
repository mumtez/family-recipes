import { notFound } from "next/navigation";
import { canManageAccounts, type Viewer } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";

/**
 * The one way into everything under /admin. Every page there, its title and every action
 * calls this first: a layout is not enough, because Next can run a page without it.
 * To anyone else these addresses do not exist. `may` is the rule for the page, if it is not about accounts.
 */
export async function requireAdmin(may = canManageAccounts): Promise<Viewer> {
  const viewer = await currentViewer();
  if (!viewer || !may(viewer)) notFound();
  return viewer;
}
