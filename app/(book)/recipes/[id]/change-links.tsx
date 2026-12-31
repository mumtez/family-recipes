import { canBringBackVersions, canEditRecipe } from "#lib/permissions.ts";
import type { Recipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { CurrentLink } from "../../current-link.tsx";
import styles from "./change-links.module.css";

/** What whoever is reading may do to the recipe's text. */
export async function ChangeLinks({ recipe }: { recipe: Recipe }) {
  const viewer = await currentViewer();
  if (!canEditRecipe(viewer, recipe)) return null;
  return (
    <p className={styles.links}>
      <CurrentLink href={`/recipes/${recipe.id}/edit`} className={styles.link}>
        {recipe.status === "draft" ? "Finish this draft" : "Edit this recipe"}
      </CurrentLink>
      {recipe.version > 1 && canBringBackVersions(viewer) && (
        <CurrentLink href={`/recipes/${recipe.id}/versions`} className={styles.link}>
          Earlier versions
        </CurrentLink>
      )}
    </p>
  );
}
