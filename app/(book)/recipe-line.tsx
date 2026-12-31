import type { RecipeSummary } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { CurrentLink } from "./current-link.tsx";
import styles from "./recipe-line.module.css";

/** One line in a list of recipes: the title, the Arabic title, and a quieter detail below. */
export function RecipeLine({ recipe, detail }: { recipe: RecipeSummary; detail: string | null }) {
  return (
    <CurrentLink href={`/recipes/${recipe.id}`} className={styles.line}>
      <span className={styles.titles}>
        <span dir="auto">{shownTitle(recipe)}</span>
        {recipe.arabicTitle && (
          <span lang="ar" dir="rtl" className={styles.arabic}>
            {recipe.arabicTitle}
          </span>
        )}
      </span>
      {detail && (
        <span className={styles.detail} dir="auto">
          {detail}
        </span>
      )}
    </CurrentLink>
  );
}
