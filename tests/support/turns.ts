import { expect } from "vitest";
import { db } from "./data.ts";

type Row = { accounts: number } | { people: number } | { recipes: number };

/**
 * Someone else holds a row for a moment, so that what is sent meanwhile gets past every check
 * that comes before the change, and then happens in this order.
 */
export async function inThisOrder<Answer>(row: Row, ...sends: (() => Promise<Answer>)[]): Promise<Answer[]> {
  const [table, id] = Object.entries(row)[0] ?? [];
  const holder = await db.connect();
  try {
    await holder.query("BEGIN");
    const { rows } = await holder.query(`SELECT pg_backend_pid() AS id FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
    const answers: Promise<Answer>[] = [];
    for (const send of sends) {
      answers.push(send());
      await expect.poll(() => waitingFor(rows[0].id), { timeout: 10_000 }).toBe(answers.length);
    }
    await holder.query("COMMIT");
    return await Promise.all(answers);
  } finally {
    // Closing it lets the others go on if a check above failed.
    holder.release(true);
  }
}

/**
 * How many connections wait for this one, also behind each other. Changing any account's role or
 * access waits for every admin, and other tests do that at the same time, so those do not count.
 */
async function waitingFor(id: number): Promise<number> {
  const { rows } = await db.query(
    `WITH RECURSIVE waiting (id) AS (
       SELECT $1::integer
       UNION SELECT pid FROM pg_stat_activity JOIN waiting ON waiting.id = ANY (pg_blocking_pids(pid))
     ) SELECT count(*)::integer AS count FROM waiting JOIN pg_stat_activity ON pid = id
       WHERE id <> $1 AND query NOT LIKE '%role = ''admin''%'`,
    [id],
  );
  return rows[0].count;
}
