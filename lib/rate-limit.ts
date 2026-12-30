import { countAttempt, deleteEndedLimits, uncountAttempt } from "#lib/queries/rate-limits.ts";

/** At most `attempts` tries for this key in `minutes`, counted from the first one. */
export type Limit = { key: string; attempts: number; minutes: number };

/**
 * Counts one attempt against each limit, in order, and says whether it may go ahead.
 * It stops at the first limit that is used up. That limit still ends when it was going to,
 * so nobody can be kept out for good.
 */
export async function takeAttempt(limits: Limit[]): Promise<boolean> {
  await deleteEndedLimits();
  for (const { key, attempts, minutes } of limits) {
    if ((await countAttempt(key, minutes)) > attempts) return false;
  }
  return true;
}

/** Takes back an attempt that went ahead, for limits that should count failures only. */
export async function giveBackAttempt(limits: Limit[]) {
  for (const { key } of limits) await uncountAttempt(key);
}
