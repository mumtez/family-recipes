import { query } from "#lib/db.ts";

/** Counts one attempt and returns how many there are in the current stretch of time. */
export async function countAttempt(key: string, minutes: number): Promise<number> {
  // One statement, so attempts sent at the same moment are all counted.
  const [row] = await query<{ attempts: number }>(
    `INSERT INTO rate_limits AS stored (key, attempts, ends_at)
     VALUES ($1, 1, now() + make_interval(mins => $2))
     ON CONFLICT (key) DO UPDATE SET
       attempts = CASE WHEN stored.ends_at > now() THEN stored.attempts + 1 ELSE 1 END,
       ends_at = CASE WHEN stored.ends_at > now() THEN stored.ends_at ELSE EXCLUDED.ends_at END
     RETURNING attempts`,
    [key, minutes],
  );
  return row?.attempts ?? 1;
}

export async function uncountAttempt(key: string) {
  await query("UPDATE rate_limits SET attempts = attempts - 1 WHERE key = $1 AND attempts > 0", [key]);
}

export async function deleteEndedLimits() {
  // Skips rows in use, so two of these at once cannot block each other.
  await query(
    `DELETE FROM rate_limits WHERE key IN
       (SELECT key FROM rate_limits WHERE ends_at <= now() FOR UPDATE SKIP LOCKED)`,
  );
}
