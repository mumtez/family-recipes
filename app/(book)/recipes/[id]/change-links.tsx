import { canChangePhotos, canEditRecipe, canRestoreVersions } from "#lib/permissions.ts";
import type { Recipe } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { CurrentLink } from "../../current-link.tsx";
import styles from "./change-links.module.css";

/** What whoever is reading may change about the recipe. */
export async function ChangeLinks({ recipe, hasPhotos }: { recipe: Recipe; hasPhotos: boolean }) {
  const viewer = await currentViewer();
  if (!canEditRecipe(viewer, recipe)) return null;
  return (
    <p className={styles.links}>
      <CurrentLink href={`/recipes/${recipe.id}/edit`} className={styles.link}>
        {recipe.status === "draft" ? "Finish this draft" : "Edit this recipe"}
      </CurrentLink>
      {canChangePhotos(viewer, recipe) && (
        <CurrentLink href={`/recipes/${recipe.id}/photos`} className={styles.link}>
          {hasPhotos ? "Change photos" : "Add photos"}
        </CurrentLink>
      )}
      {recipe.version > 1 && canRestoreVersions(viewer) && (
        <CurrentLink href={`/recipes/${recipe.id}/versions`} className={styles.link}>
          Earlier versions
        </CurrentLink>
      )}
    </p>
  );
}
