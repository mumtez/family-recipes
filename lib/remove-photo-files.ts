import { deletePhotoFiles } from "#lib/photo-files.ts";
import { forgetLooseFile, listLooseFiles } from "#lib/queries/photos.ts";

/**
 * Removes the files of every photo that is gone from the database, and what a crash left behind.
 * Call it after deleting photos, or recipes, people or meals that may have some: the database notes
 * their files by itself. If it fails halfway, the next call goes on from there.
 */
export async function removeLoosePhotoFiles() {
  for (const fileName of await listLooseFiles()) {
    await deletePhotoFiles(fileName);
    // Only now, or a crash in between would leave files that nobody knows of.
    await forgetLooseFile(fileName);
  }
}
