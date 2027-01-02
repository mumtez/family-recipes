import { findAverageStars } from "#lib/queries/ratings.ts";
import page from "../../../book-page.module.css";
import styles from "./rating.module.css";
import { ratingText } from "./rating-text.ts";
import { Star } from "./star.tsx";

/** What everyone thinks of the recipe, or nothing before the first rating. */
export async function AverageRating({ recipeId }: { recipeId: number }) {
  const rating = await findAverageStars(recipeId);
  if (!rating) return null;
  return (
    <p className={`${page.quiet} ${styles.average}`}>
      <Star className={styles.averageStar} />
      {ratingText(rating.average, rating.count)}
    </p>
  );
}
