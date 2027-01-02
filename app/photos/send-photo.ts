import { readPhotoFile } from "#lib/photo-files.ts";
import { photoSizes, type PhotoSize } from "#lib/photo-rules.ts";

export const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

export const asPhotoSize = (text: string) => photoSizes.find((each) => String(each) === text);

/** `name` is the same for no other photo. */
type Found = { name: string; fileName: string; size: PhotoSize; isForVisitors: boolean };

/** Answers with a photo. Ask the permissions module before calling it. */
export async function sendPhoto(request: Request, { name, fileName, size, isForVisitors }: Found): Promise<Response> {
  // What visitors may see stays a while in the browser that asked, and nowhere in between. Anything
  // else is not kept at all, because someone else may use the same browser after signing out.
  // The picture at an address never changes.
  const headers = {
    "Cache-Control": isForVisitors ? "private, max-age=600" : "private, no-store",
    ETag: `"${name}-${size}"`,
  };
  if (request.headers.get("If-None-Match") === headers.ETag) return new Response(null, { status: 304, headers });
  const file = await readPhotoFile(fileName, size);
  if (!file) return notFound();
  return new Response(new Uint8Array(file), {
    headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" },
  });
}
