import { query, transaction } from "#lib/db.ts";
import { PHOTOS_PER_MEAL } from "#lib/meal-rules.ts";
import { claimFiles, type NewPhoto, type Photo } from "#lib/queries/photos.ts";

/** In the order they were added. The first one stands for the meal in the list of meals. */
export function listMealPhotos(mealId: number): Promise<Photo[]> {
  return query<Photo>("SELECT id, NULL AS caption, width, height FROM meal_photos WHERE meal_id = $1 ORDER BY id", [
    mealId,
  ]);
}

/** Where a photo's files are, and the meal it is of. */
export async function findMealPhoto(id: number): Promise<{ fileName: string; mealId: number } | undefined> {
  const [photo] = await query<{ fileName: string; mealId: number }>(
    `SELECT file_name AS "fileName", meal_id AS "mealId" FROM meal_photos WHERE id = $1`,
    [id],
  );
  return photo;
}

export function addMealPhoto(mealId: number, photo: NewPhoto): Promise<"added" | "full" | "not found"> {
  return transaction(async (query) => {
    // One at a time, or several at once could each take the last place.
    const meals = await query("SELECT id FROM meals WHERE id = $1 FOR NO KEY UPDATE", [mealId]);
    if (meals.length === 0) return "not found";
    const photos = await query("SELECT id FROM meal_photos WHERE meal_id = $1", [mealId]);
    if (photos.length >= PHOTOS_PER_MEAL) return "full";
    await claimFiles(query, photo.fileName);
    await query("INSERT INTO meal_photos (meal_id, file_name, width, height, bytes) VALUES ($1, $2, $3, $4, $5)", [
      mealId,
      photo.fileName,
      photo.width,
      photo.height,
      photo.bytes,
    ]);
    return "added";
  });
}

/** Its files go with `removeLoosePhotoFiles`. */
export async function deleteMealPhoto(id: number) {
  await query("DELETE FROM meal_photos WHERE id = $1", [id]);
}
