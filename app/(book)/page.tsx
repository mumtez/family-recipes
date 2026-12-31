import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { findNewestRecipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import styles from "./home.module.css";
import { RecipeLine } from "./recipe-line.tsx";

/** The contents are the home page. This fills the facing page on wide screens. */
export default async function HomePage() {
  const newest = await findNewestRecipe(visibleRecipeStatuses(await currentViewer()));
  if (!newest) return null;
  return (
    <aside className={styles.facing} aria-label="Start here">
      <h2>Pick a recipe from the contents</h2>
      <p>Or start with the newest one, from <bdi>{newest.personName}</bdi>.</p>
      <RecipeLine recipe={newest} detail={newest.description} />
    </aside>
  );
}
