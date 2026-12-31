/** Next runs this once when the server starts, and not during the build. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Imported here, because it needs Node.
  const { unusableSettings } = await import("#lib/settings.ts");
  const names = unusableSettings();
  if (names.length === 0) return;
  console.error(`Cannot start. Missing or unusable settings: ${names.join(", ")}`);
  // Throwing here would leave a server running that answers every request with an error.
  process.exit(1);
}
