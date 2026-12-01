import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import { runMigrations } from "./migration-runner.js";

const directory = join(dirname(fileURLToPath(import.meta.url)), "../database/migrations");
const client = await pool.connect();
try {
  await client.query("SELECT pg_advisory_lock($1)", [5032026]);
  const result = await runMigrations(client, directory, (name) => process.stdout.write(`Applied ${name}\n`));
  process.stdout.write(`Database schema is current (${result.applied} migration${result.applied === 1 ? "" : "s"}).\n`);
} finally {
  await client.query("SELECT pg_advisory_unlock($1)", [5032026]).catch(() => undefined);
  client.release();
  await pool.end();
}
