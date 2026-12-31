import { createHash, randomBytes } from "node:crypto";

/** A random value that proves something to whoever holds it. Only its hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url");

export const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
