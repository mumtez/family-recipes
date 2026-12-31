import { z } from "zod";
import { addressId } from "#lib/address-id.ts";

const id = z.string().transform(addressId).pipe(z.number());

export const newCommentForm = z.object({ recipeId: id, text: z.string().trim().min(1) });
