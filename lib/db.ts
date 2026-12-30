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
