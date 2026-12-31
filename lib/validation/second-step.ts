import { z } from "zod";

/** A code from an authenticator app. Apps show it with a space in the middle. */
export const codeForm = z.object({
  code: z
    .string()
    .transform((typed) => typed.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[0-9]{6}$/)),
});

/** A recovery code, in the form it was shown, however it was typed. */
export const recoveryCodeForm = z.object({
  recoveryCode: z
    .string()
    .max(100)
    .transform((typed) =>
      typed
        .toLowerCase()
        .replace(/[\s-]/g, "")
        .replace(/[il]/g, "1")
        .replace(/o/g, "0")
        .replace(/(.{4})(?=.)/g, "$1-"),
    )
    .pipe(z.string().length(19)),
});
