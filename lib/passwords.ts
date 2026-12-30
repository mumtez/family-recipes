import { randomUUID } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

// OWASP's Argon2id settings. The library's default algorithm is Argon2id, and it works on
// Node's four background threads, so at most four hashes use memory at once.
const settings = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

// The same letters can be typed as different bytes on different keyboards.
const normalise = (password: string) => password.normalize("NFKC");

export function hashPassword(password: string): Promise<string> {
  return hash(normalise(password), settings);
}

// Nobody knows this password, so nothing ever matches it.
let unmatchable: Promise<string> | undefined;

/** Takes as long for an account that does not exist, so the time gives nothing away. */
export async function passwordMatches(storedHash: string | undefined, password: string): Promise<boolean> {
  unmatchable ??= hashPassword(randomUUID());
  const matches = await verify(storedHash ?? (await unmatchable), normalise(password));
  return matches && storedHash !== undefined;
}
