import { z } from "zod";
import { addressId } from "#lib/address-id.ts";

// Fields that more than one form has.

// A limit, because hashing a very long password would keep the server busy.
export const PASSWORD_MAX = 128;

/** The number of a row, from a hidden field. */
export const rowId = z.string().transform(addressId).pipe(z.number());

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Use at most 254 characters.")
  .pipe(z.email("Enter an email address, like name@example.com."));
