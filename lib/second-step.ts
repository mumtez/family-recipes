import { randomBytes } from "node:crypto";
import { generateSecret, generateURI, verify } from "otplib";
import {
  createSecondStep,
  findSecondStep,
  findSetUp,
  replaceRecoveryCodes,
  saveSetUpSecret,
  spendRecoveryCode,
  spendTimeStep,
} from "#lib/queries/second-steps.ts";
import { giveBackAttempt, takeAttempt, type Limit } from "#lib/rate-limit.ts";
import { seal, unseal } from "#lib/secrets.ts";
import { hashOf } from "#lib/tokens.ts";

const ownerOf = (accountId: number) => `second step of account ${accountId}`;

/** The 30-second step a code belongs to, or undefined if it is wrong or not later than `after`. */
async function timeStepOf(secret: string, code: string, after?: number): Promise<number | undefined> {
  // One step either way, for a slow typist or a phone whose clock is a little off.
  const result = await verify({ secret, token: code, epochTolerance: 30, ...(after && { afterTimeStep: after }) });
  return result.valid && "timeStep" in result ? result.timeStep : undefined;
}

// Without letters that are easy to mistake: i and l for 1, o for 0.
const LETTERS = "0123456789abcdefghjkmnpqrstvwxyz";

/** Sixteen random letters of 5 bits each. That is too many to guess, so a plain hash is enough. */
function newRecoveryCode(): string {
  const letters = Array.from(randomBytes(16), (byte) => LETTERS[byte % 32]).join("");
  return letters.replace(/(.{4})(?=.)/g, "$1-");
}

function newRecoveryCodes() {
  const codes = Array.from({ length: 10 }, newRecoveryCode);
  return { codes, hashes: codes.map(hashOf) };
}

/** Chooses the secret this browser will be shown. */
export async function startSetUp(sessionHash: string, accountId: number) {
  await saveSetUpSecret(sessionHash, seal(generateSecret(), ownerOf(accountId)));
}

/** What to type or scan into an authenticator app, once setting up has started. */
export async function setUpDetails(sessionHash: string, accountId: number, displayName: string) {
  const setUp = await findSetUp(sessionHash);
  if (!setUp) return undefined;
  const secret = unseal(setUp.secret, ownerOf(accountId));
  return { secret, address: generateURI({ issuer: "Family recipes", label: displayName, secret }) };
}

/**
 * Switches the second step on if the code is right. All sessions end, so start a new one after.
 * Tries are not limited, because the page already shows this person the secret: there is nothing
 * to guess. Never call this for anyone who has not been shown it.
 */
export async function finishSetUp(
  sessionHash: string,
  accountId: number,
  code: string,
): Promise<{ recoveryCodes: string[]; passwordHash: string } | "wrong" | "already on"> {
  const setUp = await findSetUp(sessionHash);
  if (!setUp) return "wrong";
  const { secret, passwordHash } = setUp;
  const timeStep = await timeStepOf(unseal(secret, ownerOf(accountId)), code);
  if (timeStep === undefined) return "wrong";
  const { codes, hashes } = newRecoveryCodes();
  const isOn = await createSecondStep({ accountId, passwordHash }, secret, timeStep, hashes);
  return isOn ? { recoveryCodes: codes, passwordHash } : "already on";
}

/**
 * Whoever gets this far knows the password. Few wrong codes a day are allowed for the whole
 * account, because a code has only six digits. If a thief uses them up, recovery codes still work.
 */
const codeLimits = (accountId: number, address = "unknown"): Limit[] => [
  { key: `code for account ${accountId} from ${address}`, attempts: 5, minutes: 15 },
  { key: `code for account ${accountId}`, attempts: 20, minutes: 24 * 60 },
];

// Recovery codes cannot be guessed, so there is no limit that one stranger could use up for all.
const recoveryLimits = (accountId: number, address = "unknown"): Limit[] => [
  { key: `recovery code for account ${accountId} from ${address}`, attempts: 10, minutes: 15 },
];

/** Checks a code from the authenticator app and uses it up. */
export async function checkCode(
  accountId: number,
  code: string,
  address: string | undefined,
): Promise<"right" | "wrong" | "slowed"> {
  const limits = codeLimits(accountId, address);
  if (!(await takeAttempt(limits))) return "slowed";
  const stored = await findSecondStep(accountId);
  if (!stored) return "wrong";
  const timeStep = await timeStepOf(unseal(stored.secret, ownerOf(accountId)), code, stored.lastTimeStep);
  if (timeStep === undefined || !(await spendTimeStep(accountId, timeStep))) return "wrong";
  await giveBackAttempt(limits);
  return "right";
}

/** Checks a recovery code and uses it up. */
export async function checkRecoveryCode(
  accountId: number,
  code: string,
  address: string | undefined,
): Promise<"right" | "wrong" | "slowed"> {
  const limits = recoveryLimits(accountId, address);
  if (!(await takeAttempt(limits))) return "slowed";
  if (!(await spendRecoveryCode(accountId, hashOf(code)))) return "wrong";
  await giveBackAttempt(limits);
  return "right";
}

/** Makes a new set of recovery codes. The old ones stop working. */
export async function renewRecoveryCodes(accountId: number): Promise<string[]> {
  const { codes, hashes } = newRecoveryCodes();
  await replaceRecoveryCodes(accountId, hashes);
  return codes;
}
