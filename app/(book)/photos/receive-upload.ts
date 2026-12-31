import { revalidatePath } from "next/cache";
import { addPhoto } from "#lib/add-photo.ts";
import { PHOTO_BYTES_MAX, type PhotoProblem } from "#lib/photo-rules.ts";
import type { NewPhoto } from "#lib/queries/photos.ts";
import { takeAttempt } from "#lib/rate-limit.ts";

// Each one is held in memory while it arrives and waits for its turn.
const ARRIVING_MAX = 6;
/** Room for the form around the file. */
const FORM_BYTES = 64 * 1024;

// Kept on globalThis, because each handler can have a copy of this module of its own.
const store = globalThis as typeof globalThis & { photosArriving?: number };

const statuses: Record<PhotoProblem, number> = {
  missing: 400,
  "too-large": 413,
  "not-a-photo": 415,
  damaged: 422,
  "too-many-pixels": 422,
  moving: 422,
  full: 409,
  taken: 409,
  "no-room": 507,
  slowed: 429,
  busy: 503,
  failed: 500,
  "signed-out": 401,
};

/**
 * Takes one photo from a form and saves it with `save`. Ask the permissions module before
 * calling it. Returns "not found" if what the photo is for is gone.
 */
export async function receiveUpload(
  request: Request,
  accountId: number,
  save: (photo: NewPhoto) => Promise<"added" | "full" | "taken" | "not found">,
): Promise<"added" | "not found" | PhotoProblem> {
  if (Number(request.headers.get("Content-Length") ?? 0) > PHOTO_BYTES_MAX + FORM_BYTES) return "too-large";
  if ((store.photosArriving ?? 0) >= ARRIVING_MAX) return "busy";
  store.photosArriving = (store.photosArriving ?? 0) + 1;
  try {
    // Ten recipes with ten photos each.
    if (!(await takeAttempt([{ key: `photos of ${accountId}`, attempts: 100, minutes: 60 }]))) return "slowed";
    const file = await readFile(request);
    if (typeof file === "string") return file;
    const result = await addPhoto(file, save);
    if (result === "added") revalidatePath("/", "layout");
    return result;
  } finally {
    store.photosArriving -= 1;
  }
}

async function readFile(request: Request): Promise<Buffer | PhotoProblem> {
  // The stated length can be missing or wrong, so what arrives is counted too.
  const chunks: Uint8Array[] = [];
  const most = PHOTO_BYTES_MAX + FORM_BYTES;
  let length = 0;
  try {
    for await (const chunk of request.body ?? []) {
      length += chunk.length;
      if (length <= most) chunks.push(chunk);
      else chunks.length = 0;
      // Whoever is still sending cannot read the answer yet, so a little more is let through and dropped.
      if (length > 3 * most) return "too-large";
    }
    if (length > most) return "too-large";
    const headers = { "Content-Type": request.headers.get("Content-Type") ?? "" };
    const file = (await new Response(Buffer.concat(chunks), { headers }).formData()).get("photo");
    if (!(file instanceof File) || file.size === 0) return "missing";
    if (file.size > PHOTO_BYTES_MAX) return "too-large";
    return Buffer.from(await file.arrayBuffer());
  } catch {
    // Not a form, or the connection broke off.
    return "missing";
  }
}

/** A short answer for the page's own script, or for a plain form the page again, with the problem on it. */
export function answerUpload(request: Request, result: "added" | PhotoProblem, page: string): Response {
  const headers = { "Cache-Control": "private, no-store" };
  const problem = result === "added" ? undefined : result;
  if (request.headers.get("Accept") === "application/json") {
    return Response.json(problem ? { problem } : {}, { status: problem ? statuses[problem] : 200, headers });
  }
  const address = problem === "signed-out" ? "/sign-in" : `${page}${problem ? `?problem=${problem}` : ""}`;
  return new Response(null, { status: 303, headers: { ...headers, Location: address } });
}
