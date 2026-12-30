// Applies every migration that has not run yet, in name order, as the owner account.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";

const LOCK_ID = 7_201_001;
const folder = new URL("./migrations/", import.meta.url);

const names = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
const badName = names.find((name) => !/^\d{3}_[a-z0-9_]+\.sql$/.test(name));
if (badName) throw new Error(`Migration name must look like 010_short_name.sql: ${badName}`);

const db = new Client({ connectionString: process.env.OWNER_DATABASE_URL });
await db.connect();
try {
  await db.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
  // A schema of its own, so the site's account cannot touch the record.
  await db.query("CREATE SCHEMA IF NOT EXISTS migrations");
  await db.query(`
    CREATE TABLE IF NOT EXISTS migrations.applied (
      name text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
  const { rows } = await db.query<{ name: string; checksum: string }>(
    "SELECT name, checksum FROM migrations.applied",
  );
  const applied = new Map(rows.map((row) => [row.name, row.checksum]));

  for (const name of names) {
    const sql = await readFile(new URL(name, folder), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (applied.has(name)) {
      if (applied.get(name) !== checksum) {
        throw new Error(`${name} was changed after it was applied. Add a new migration instead.`);
      }
      continue;
    }
    await db.query("BEGIN");
    try {
      await db.query(sql);
      await db.query("INSERT INTO migrations.applied (name, checksum) VALUES ($1, $2)", [
        name,
        checksum,
      ]);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw new Error(`Migration ${name} failed and was undone`, { cause: error });
    }
    console.log(`Applied ${name}`);
  }
} finally {
  await db.end();
}
