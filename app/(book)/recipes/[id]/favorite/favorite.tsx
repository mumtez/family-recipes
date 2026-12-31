import { canRateAndKeepFavorites } from "#lib/permissions.ts";
import { isFavoriteOf } from "#lib/queries/favorites.ts";
import { currentViewer } from "#lib/session.ts";
import rating from "../rating/rating.module.css";
import { setFavorite } from "./actions.ts";
import styles from "./favorite.module.css";

/** Adds the recipe to the favorites of whoever is reading, or takes it out. */
export async function Favorite({ recipeId }: { recipeId: number }) {
  const viewer = await currentViewer();
  if (!canRateAndKeepFavorites(viewer)) return null;
  const isFavorite = await isFavoriteOf(viewer.id, recipeId);
  return (
    <section aria-labelledby="your-favorites">
      <h2 id="your-favorites">Your favorites</h2>
      <p role="status" className={rating.status}>
        {isFavorite ? "This is one of your favorites." : "This is not one of your favorites."}
      </p>
      <form action={setFavorite} className={styles.form}>
        <input type="hidden" name="recipeId" value={recipeId} />
        <input type="hidden" name="favorite" value={isFavorite ? "no" : "yes"} />
        <button className={isFavorite ? rating.quiet : rating.save}>
          {isFavorite ? "Remove from favorites" : "Add to favorites"}
        </button>
        <span className={rating.status}>Only you can see your favorites.</span>
      </form>
    </section>
  );
}
