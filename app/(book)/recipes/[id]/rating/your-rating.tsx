import { canRateAndKeepFavorites } from "#lib/permissions.ts";
import { findStarsFrom } from "#lib/queries/ratings.ts";
import { currentViewer } from "#lib/session.ts";
import { RatingForm } from "./rating-form.tsx";

/** The stars of whoever is reading, for those who may rate. */
export async function YourRating({ recipeId }: { recipeId: number }) {
  const viewer = await currentViewer();
  if (!canRateAndKeepFavorites(viewer)) return null;
  const stars = await findStarsFrom(viewer.id, recipeId);
  return (
    <section aria-labelledby="your-rating">
      <h2 id="your-rating">Your rating</h2>
      <RatingForm recipeId={recipeId} stars={stars} />
    </section>
  );
}
