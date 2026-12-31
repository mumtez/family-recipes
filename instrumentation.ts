/** Next runs this once when the server starts, and not during the build. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Both imported here, because Next also builds this file for a runtime that lacks what they need.
    const { unusableSettings } = await import("#lib/settings.ts");
    const names = unusableSettings();
    if (names.length > 0) {
      console.error(`Cannot start. Missing or unusable settings: ${names.join(", ")}`);
      // Throwing here would leave a server running that answers every request with an error.
      process.exit(1);
    }
    const { keepEmptyingTrash } = await import("#lib/empty-trash.ts");
    keepEmptyingTrash();
  }
}
