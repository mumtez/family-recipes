import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { photoSizes, type PhotoSize } from "#lib/photo-rules.ts";

/** One picture in every size. */
export type PhotoFiles = Record<PhotoSize, Buffer>;

// Only a generated name ever gets here, never one from an address or an upload.
const pathOf = (fileName: string, size: PhotoSize) =>
  path.join(/* turbopackIgnore: true */ process.env.PHOTOS_DIR ?? "", `${fileName}-${size}.webp`);

export async function writePhotoFiles(fileName: string, files: PhotoFiles) {
  // "wx" never writes over a file that is there.
  for (const size of photoSizes) await writeFile(pathOf(fileName, size), files[size], { flag: "wx", mode: 0o600 });
}

/** Undefined when the file is not there. */
export async function readPhotoFile(fileName: string, size: PhotoSize): Promise<Buffer | undefined> {
  try {
    return await readFile(pathOf(fileName, size));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    console.error(`Photo file missing: ${fileName}-${size}.webp`);
    return undefined;
  }
}

/** It is fine if some or all of them are gone already. */
export async function deletePhotoFiles(fileName: string) {
  for (const size of photoSizes) await rm(pathOf(fileName, size), { force: true });
}
