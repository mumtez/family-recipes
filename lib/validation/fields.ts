import { z } from "zod";

// Fields that more than one form has.

// A limit, because hashing a very long password would keep the server busy.
export const PASSWORD_MAX = 128;

/** The number of a row, from a hidden field. Up to nine digits always fits a PostgreSQL integer. */
export const rowId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Use at most 254 characters.")
  .pipe(z.email("Enter an email address, like name@example.com."));
