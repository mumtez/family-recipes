// What the site takes and keeps, for the server and the pages alike.

/** The longest side of each size kept, in pixels. */
export const photoSizes = [480, 960, 1920] as const;
export type PhotoSize = (typeof photoSizes)[number];

export const PHOTOS_PER_RECIPE = 10;
export const PHOTO_BYTES_MAX = 15 * 1024 * 1024;

/** Why a photo was not added, by the short name that an answer carries. */
export const photoProblems = {
  missing: "Choose a photo first.",
  "too-large": "This file is larger than 15 MB. Choose a smaller one.",
  "not-a-photo": "The site cannot read this file. Choose a JPEG, PNG, WebP or HEIC photo.",
  damaged: "This photo could not be opened. The file may be damaged.",
  "too-many-pixels": "This picture has more than 50 megapixels. Choose a smaller one.",
  moving: "This file has more than one picture in it. Choose a still photo.",
  full: `This recipe already has ${PHOTOS_PER_RECIPE} photos. Remove one first.`,
  taken: "Someone else added the photo that is here now. Only they or the admin can change it.",
  "no-room": "The site has no room for more photos. Tell the admin.",
  slowed: "That is a lot of photos at once. Wait an hour, then try again.",
  busy: "The site is busy with other photos. Try again in a minute.",
  failed: "This photo could not be saved. Try again.",
  "signed-out": "You are signed out. Sign in from another tab, then try again.",
} as const;
export type PhotoProblem = keyof typeof photoProblems;

/** Text from an address or an answer, if it names a problem. */
export function asPhotoProblem(text: unknown): PhotoProblem | undefined {
  return typeof text === "string" && Object.hasOwn(photoProblems, text) ? (text as PhotoProblem) : undefined;
}
