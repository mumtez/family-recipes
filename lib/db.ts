import { Pool, type QueryResultRow } from "pg";

// Kept on globalThis so that reloading code in development does not open new pools.
const store = globalThis as typeof globalThis & { recipesPool?: Pool };

function pool(): Pool {
  if (!store.recipesPool) {
    store.recipesPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Lets a command finish without waiting for idle connections to close.
      allowExitOnIdle: true,
    });
    // Without a listener, a dropped idle connection would stop the whole site.
    store.recipesPool.on("error", (error) => console.error("Database connection lost:", error.message));
  }
  return store.recipesPool;
}

/** Runs one statement. Values always go in `values`, never into the SQL text. */
export async function query<Row extends QueryResultRow>(sql: string, values: unknown[] = []) {
  const { rows } = await pool().query<Row>(sql, values);
  return rows;
}

export type Query = typeof query;

/** Runs several statements that must all happen or not at all. They must use the `query` passed in. */
export async function transaction<Result>(work: (query: Query) => Promise<Result>): Promise<Result> {
  const client = await pool().connect();
  let failure: unknown;
  try {
    await client.query("BEGIN");
    const result = await work(async (sql, values = []) => (await client.query(sql, values)).rows);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    // Closing the connection also undoes what was not committed.
    client.release(failure !== undefined);
  }
}
