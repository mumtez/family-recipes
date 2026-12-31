import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// For secrets the site must be able to read again. Anything else is stored hashed.

const ALGORITHM = "aes-256-gcm";
const key = () => Buffer.from(process.env.SECRETS_KEY ?? "", "hex");

/** Encrypts a secret. It opens only with the same `owner`, so copying it to another row is useless. */
export function seal(secret: string, owner: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key(), nonce).setAAD(Buffer.from(owner));
  const text = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [nonce, cipher.getAuthTag(), text].map((part) => part.toString("base64url")).join(".");
}

/** Throws if the text was changed, or was sealed with another key or for another owner. */
export function unseal(sealed: string, owner: string): string {
  const [nonce, tag, text] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
  if (!nonce || !tag || !text) throw new Error("Not a sealed secret");
  const decipher = createDecipheriv(ALGORITHM, key(), nonce, { authTagLength: 16 });
  decipher.setAAD(Buffer.from(owner)).setAuthTag(tag);
  return Buffer.concat([decipher.update(text), decipher.final()]).toString("utf8");
}
