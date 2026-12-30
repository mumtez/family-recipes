import { unusableSettings } from "#lib/settings.ts";

/** Next runs this once when the server starts, and not during the build. */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const names = unusableSettings();
  if (names.length === 0) return;
  console.error(`Cannot start. Missing or unusable settings: ${names.join(", ")}`);
  // Throwing here would leave a server running that answers every request with an error.
  process.exit(1);
}
