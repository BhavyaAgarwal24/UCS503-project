import { pool } from "./db.js";

try {
  const result = await pool.query("SELECT name, applied_at FROM schema_migrations ORDER BY name");
  for (const row of result.rows) process.stdout.write(`${row.name}\t${row.applied_at.toISOString()}\n`);
  process.stdout.write(`Applied migrations: ${result.rowCount}\n`);
} catch (error) {
  process.stderr.write(`Database status failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
