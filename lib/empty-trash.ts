import { removeExpiredRecipes } from "#lib/queries/trash.ts";

const DAY = 24 * 60 * 60 * 1000;

/** Removes recipes for good after their 30 days in the trash. What is kept outside the database goes here too. */
async function emptyTrash() {
  const ids = await removeExpiredRecipes();
  if (ids.length > 0) console.log(`Removed from the trash for good: ${ids.length}`);
}

/**
 * Empties the trash now and then daily, for as long as the server runs. The site does not wait
 * for it, and a failure is only logged: the next run makes up for it, and until then nobody can
 * see or restore those recipes anyway.
 */
export function keepEmptyingTrash() {
  const run = () =>
    emptyTrash().catch((error: unknown) =>
      console.error("Could not empty the trash:", error instanceof Error ? error.message : error),
    );
  void run();
  setInterval(run, DAY).unref();
}
