import { query, transaction, type Query } from "#lib/db.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import { PHOTOS_PER_RECIPE } from "#lib/photo-rules.ts";
import { holdRecipe } from "#lib/queries/recipes.ts";

/** What a page needs to show a photo. */
export type Photo = { id: number; caption: string | null; width: number; height: number };

/** In order. The first one is the main photo. */
export function listRecipePhotos(recipeId: number): Promise<Photo[]> {
  return query<Photo>("SELECT id, caption, width, height FROM photos WHERE recipe_id = $1 ORDER BY position", [
    recipeId,
  ]);
}

/** `addedBy` is null when nobody knows. */
export type PersonPhoto = Photo & { addedBy: number | null };

export async function findPersonPhoto(personId: number, run: Query = query): Promise<PersonPhoto | undefined> {
  const [photo] = await run<PersonPhoto>(
    `SELECT id, caption, width, height, added_by AS "addedBy" FROM photos WHERE person_id = $1`,
    [personId],
  );
  return photo;
}

export type PhotoOwner = { recipeId: number } | { personId: number };

/** Where a photo's files are, and whose it is. The photos of a deleted recipe are not found. */
export async function findPhoto(id: number): Promise<{ fileName: string; owner: PhotoOwner } | undefined> {
  const [photo] = await query<{ fileName: string; recipeId: number | null; personId: number }>(
    `SELECT file_name AS "fileName", recipe_id AS "recipeId", photos.person_id AS "personId"
       FROM photos
       LEFT JOIN recipes ON recipes.id = photos.recipe_id
      WHERE photos.id = $1 AND (photos.person_id IS NOT NULL OR recipes.id IS NOT NULL)`,
    [id],
  );
  if (!photo) return undefined;
  const { fileName, recipeId, personId } = photo;
  return { fileName, owner: recipeId === null ? { personId } : { recipeId } };
}

const PHOTO_STORAGE_LOCK = 100_001;

/** Notes files that are about to be written. False when they would not fit in the storage allowed. */
export function reserveStorage(fileName: string, bytes: number, bytesAllowed: number): Promise<boolean> {
  return transaction(async (query) => {
    // One at a time, or several at once could each take the last of the room.
    await query("SELECT pg_advisory_xact_lock($1)", [PHOTO_STORAGE_LOCK]);
    const reserved = await query(
      `INSERT INTO loose_photo_files (file_name, bytes, remove_after)
       SELECT $1, $2::integer, now() + interval '1 hour'
        WHERE (SELECT coalesce(sum(bytes), 0) FROM photos)
            + (SELECT coalesce(sum(bytes), 0) FROM meal_photos)
            + (SELECT coalesce(sum(bytes), 0) FROM loose_photo_files) + $2::integer <= $3::bigint
       RETURNING file_name`,
      [fileName, bytes, bytesAllowed],
    );
    return reserved.length > 0;
  });
}

export type NewPhoto = { fileName: string; width: number; height: number; bytes: number };

/** Its files now belong to a photo. If they were given up on in the meantime, nothing is saved. */
export async function claimFiles(query: Query, fileName: string) {
  const claimed = await query(
    "DELETE FROM loose_photo_files WHERE file_name = $1 AND remove_after > now() RETURNING file_name",
    [fileName],
  );
  if (claimed.length === 0) throw new Error("The photo took too long to save");
}

/** Whether the recipe is there. Until the end of the transaction, nobody else can change its photos. */
async function lockPhotosOf(query: Query, recipeId: number, statuses: RecipeStatus[]): Promise<boolean> {
  await query("SELECT id FROM recipes WHERE id = $1 FOR NO KEY UPDATE", [recipeId]);
  return holdRecipe(query, recipeId, statuses);
}

export function addRecipePhoto(
  recipeId: number,
  photo: NewPhoto,
  statuses: RecipeStatus[],
): Promise<"added" | "full" | "not found"> {
  return transaction(async (query) => {
    if (!(await lockPhotosOf(query, recipeId, statuses))) return "not found";
    const photos = await query("SELECT id FROM photos WHERE recipe_id = $1", [recipeId]);
    if (photos.length >= PHOTOS_PER_RECIPE) return "full";
    await claimFiles(query, photo.fileName);
    await query(
      "INSERT INTO photos (recipe_id, position, file_name, width, height, bytes) VALUES ($1, $2, $3, $4, $5, $6)",
      [recipeId, photos.length + 1, photo.fileName, photo.width, photo.height, photo.bytes],
    );
    return "added";
  });
}

/** What the permissions module says about the photo a person has, or about there being none. */
type MayChange = (photo: PersonPhoto | undefined) => boolean;

/** Why the person's photo cannot be changed, if so. Until the end of the transaction, nobody else can change it. */
async function lockPersonPhoto(query: Query, personId: number, mayChange: MayChange) {
  const people = await query("SELECT id FROM people WHERE id = $1 FOR NO KEY UPDATE", [personId]);
  if (people.length === 0) return "not found";
  // Someone else may have added one since the page was opened, or while this waited.
  return mayChange(await findPersonPhoto(personId, query)) ? undefined : "taken";
}

/** Takes the place of the photo the person had, if any. */
export function setPersonPhoto(
  personId: number,
  photo: NewPhoto,
  addedBy: number,
  mayChange: MayChange,
): Promise<"added" | "taken" | "not found"> {
  return transaction(async (query) => {
    const refusal = await lockPersonPhoto(query, personId, mayChange);
    if (refusal) return refusal;
    await claimFiles(query, photo.fileName);
    await query("DELETE FROM photos WHERE person_id = $1", [personId]);
    await query(
      "INSERT INTO photos (person_id, file_name, width, height, bytes, added_by) VALUES ($1, $2, $3, $4, $5, $6)",
      [personId, photo.fileName, photo.width, photo.height, photo.bytes, addedBy],
    );
    return "added";
  });
}

export type PhotoMove = "main" | "earlier" | "later";

/** Puts the recipe's photos in this order, numbered from 1. */
async function number(query: Query, ids: number[]) {
  await query(
    `UPDATE photos SET position = place.position
       FROM unnest($1::integer[]) WITH ORDINALITY AS place (id, position)
      WHERE photos.id = place.id`,
    [ids],
  );
}

async function photoIds(query: Query, recipeId: number): Promise<number[]> {
  const photos = await query<{ id: number }>("SELECT id FROM photos WHERE recipe_id = $1 ORDER BY position", [recipeId]);
  return photos.map(({ id }) => id);
}

/** Returns the photo's new place, counted from 1. Moving the first one earlier leaves it where it is. */
export function movePhoto(
  recipeId: number,
  photoId: number,
  move: PhotoMove,
  statuses: RecipeStatus[],
): Promise<number | "not found"> {
  return transaction(async (query) => {
    if (!(await lockPhotosOf(query, recipeId, statuses))) return "not found";
    const ids = await photoIds(query, recipeId);
    const from = ids.indexOf(photoId);
    if (from === -1) return "not found";
    const to = { main: 0, earlier: Math.max(from - 1, 0), later: Math.min(from + 1, ids.length - 1) }[move];
    ids.splice(to, 0, ...ids.splice(from, 1));
    await number(query, ids);
    return to + 1;
  });
}

/** Deletes it from the recipe. Its files go with `removeLoosePhotoFiles`. */
export function deleteRecipePhoto(
  recipeId: number,
  photoId: number,
  statuses: RecipeStatus[],
): Promise<"deleted" | "not found"> {
  return transaction(async (query) => {
    if (!(await lockPhotosOf(query, recipeId, statuses))) return "not found";
    const deleted = await query("DELETE FROM photos WHERE id = $1 AND recipe_id = $2 RETURNING id", [photoId, recipeId]);
    if (deleted.length === 0) return "not found";
    await number(query, await photoIds(query, recipeId));
    return "deleted";
  });
}

export function deletePersonPhoto(personId: number, mayChange: MayChange): Promise<"deleted" | "taken" | "not found"> {
  return transaction(async (query) => {
    const refusal = await lockPersonPhoto(query, personId, mayChange);
    if (refusal) return refusal;
    await query("DELETE FROM photos WHERE person_id = $1", [personId]);
    return "deleted";
  });
}

/** False when the photo is gone, or its recipe is deleted. */
export async function changeCaption(photoId: number, caption: string | null): Promise<boolean> {
  const changed = await query(
    "UPDATE photos SET caption = $2 WHERE id = $1 AND recipe_id IN (SELECT id FROM recipes) RETURNING id",
    [photoId, caption],
  );
  return changed.length > 0;
}

/** Files to remove now. Those of a photo that is being saved are not among them. */
export async function listLooseFiles(): Promise<string[]> {
  const files = await query<{ fileName: string }>(
    `SELECT file_name AS "fileName" FROM loose_photo_files WHERE remove_after <= now()`,
  );
  return files.map(({ fileName }) => fileName);
}

export async function forgetLooseFile(fileName: string) {
  await query("DELETE FROM loose_photo_files WHERE file_name = $1", [fileName]);
}
