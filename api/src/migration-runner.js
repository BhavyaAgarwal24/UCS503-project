import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export async function runMigrations(client, directory, onApplied = () => undefined) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  const applied = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((row) => row.name));
  const names = (await readdir(directory)).filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = await readFile(join(directory, name), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      applied.add(name);
      onApplied(name);
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${name} failed: ${error.message}`, { cause: error });
    }
  }
  if (!names.length) throw new Error("No SQL migrations were found.");
  return { applied: applied.size, migrations: names };
}
