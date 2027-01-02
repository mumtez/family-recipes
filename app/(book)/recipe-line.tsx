import type { RecipeSummary } from "#lib/queries/recipes.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { CurrentLink } from "./current-link.tsx";
import styles from "./recipe-line.module.css";
import { ratingText } from "./recipes/[id]/rating/rating-text.ts";
import { Star } from "./recipes/[id]/rating/star.tsx";

type Props = { recipe: RecipeSummary; detail: string | null; showsRating?: boolean };

/** One line in a list of recipes: the title, the Arabic title, and quieter details below. */
export function RecipeLine({ recipe, detail, showsRating = false }: Props) {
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
      {showsRating && (
        <span className={`${styles.detail} ${styles.rating}`}>
          {recipe.averageStars !== null && <Star className={styles.star} />}
          {recipe.averageStars === null ? "No ratings yet" : ratingText(recipe.averageStars, recipe.ratingCount)}
        </span>
      )}
    </CurrentLink>
  );
}
