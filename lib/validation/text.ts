import { z } from "zod";

// Text that people type, as the site keeps it.

export const count = (number: number) => number.toLocaleString("en");
/** Something a reader can see, and not only spaces or characters that steer the layout. */
export const isSeen = (text: string) => /[^\p{C}\p{Z}\s]/u.test(text);
export const orNull = (text: string) => (isSeen(text) ? text : null);
/** PostgreSQL text cannot hold a null character, and no recipe needs the other ones. */
const withoutControls = (text: string) => text.replace(/[^\P{Cc}\t\n]/gu, "");
export const oneLine = (text: string) => withoutControls(text).replace(/\s+/g, " ").trim();

export const short = (longest: number) =>
  z.string().transform(oneLine).pipe(z.string().max(longest, `Use at most ${count(longest)} characters.`));

export const long = (longest: number) =>
  z
    .string()
    .transform((text) => withoutControls(text).trim())
    .pipe(z.string().max(longest, `Use at most ${count(longest)} characters.`))
    .transform(orNull);
