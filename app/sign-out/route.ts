import { endSession } from "#lib/session.ts";

// A handler, not a Server Action, so the button works on every page, "not found" included,
// and the full page load that follows leaves nothing from the session on screen.
export async function POST() {
  await endSession();
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
