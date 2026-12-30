import { z } from "zod";
import { email, PASSWORD_MAX } from "./fields.ts";

// Says nothing about the rules for new passwords: here a password is only right or wrong.
export const signInForm = z.object({ email, password: z.string().min(1).max(PASSWORD_MAX) });
