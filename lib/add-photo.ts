import { randomBytes } from "node:crypto";
import { makePhoto } from "#lib/make-photo.ts";
import { deletePhotoFiles, writePhotoFiles } from "#lib/photo-files.ts";
import type { PhotoProblem } from "#lib/photo-rules.ts";
import { forgetLooseFile, reserveStorage, type NewPhoto } from "#lib/queries/photos.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { photoStorageBytes } from "#lib/settings.ts";

/** Unpacking a photo takes a lot of memory, so at most two are worked on and the others wait. */
const AT_ONCE = 2;

// Kept on globalThis, because each handler can have a copy of this module of its own.
const store = globalThis as typeof globalThis & { photoWork?: { running: number; waiting: (() => void)[] } };
const work = (store.photoWork ??= { running: 0, waiting: [] });

async function inTurn<Result>(task: () => Promise<Result>): Promise<Result> {
  // Whoever finishes hands the place on, so `running` changes only when nobody is waiting.
  if (work.running >= AT_ONCE) await new Promise<void>((resolve) => work.waiting.push(resolve));
  else work.running += 1;
  try {
    return await task();
  } finally {
    const next = work.waiting.shift();
    if (next) next();
    else work.running -= 1;
  }
}

/** Makes the sizes, writes the files and then calls `save`. If any of it fails, nothing stays. */
export async function addPhoto<Result extends string>(
  original: Buffer,
  save: (photo: NewPhoto) => Promise<Result>,
): Promise<Result | PhotoProblem> {
  const made = await inTurn(() => makePhoto(original));
  if (typeof made === "string") return made;

  const { files, ...about } = made;
  const fileName = randomBytes(16).toString("hex");
  try {
    // What is waiting to be removed takes up room too.
    await removeLoosePhotoFiles();
    if (!(await reserveStorage(fileName, about.bytes, photoStorageBytes()))) return "no-room";
    await writePhotoFiles(fileName, files);
    const saved = await save({ fileName, ...about });
    if (saved !== "added") await giveUp(fileName);
    // The photo this one took the place of.
    else await removeLoosePhotoFiles().catch(report);
    return saved;
  } catch (error) {
    report(error);
    await giveUp(fileName).catch(report);
    return "failed";
  }
}

/** The files first: if the database is what fails, it still lists them, and they are tried again later. */
async function giveUp(fileName: string) {
  await deletePhotoFiles(fileName);
  await forgetLooseFile(fileName);
}

function report(error: unknown) {
  console.error("Photo storage:", error instanceof Error ? error.message : error);
}
