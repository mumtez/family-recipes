import { unusableSettings } from "#lib/settings.ts";

/** Next runs this once when the server starts, and not during the build. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const names = unusableSettings();
    if (names.length > 0) {
      console.error(`Cannot start. Missing or unusable settings: ${names.join(", ")}`);
      // Throwing here would leave a server running that answers every request with an error.
      process.exit(1);
    }
    // Imported here, because Next also builds this file for a runtime that has no database driver.
    const { keepEmptyingTrash } = await import("#lib/empty-trash.ts");
    keepEmptyingTrash();
  }
}
