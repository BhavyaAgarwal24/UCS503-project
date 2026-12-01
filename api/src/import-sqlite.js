import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pool, withTransaction } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = resolve(process.env.TITALKS_DB_PATH ?? joinPath(here, "../data/titalks.sqlite"));
function joinPath(...parts) { return parts.join("/"); }

if (process.argv[2] !== "--confirm-import") {
  throw new Error("This import is additive. Review the source and target, back up both, then run with --confirm-import.");
}
if (!existsSync(sourcePath)) throw new Error(`SQLite source not found: ${sourcePath}`);

const sqlite = new DatabaseSync(sourcePath, { readOnly: true });
const existingTables = new Set(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name));
const report = { source: sourcePath, startedAt: new Date().toISOString(), tables: {}, failed: [] };
const getRows = (table) => existingTables.has(table) ? sqlite.prepare(`SELECT * FROM "${table}"`).all() : [];
const stamp = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return new Date(value);
  const text = String(value);
  return new Date(text.includes("T") || text.endsWith("Z") ? text : `${text.replace(" ", "T")}Z`);
};

try {
  await withTransaction(async (client) => {
    const insertRows = async (table, columns, rows, convert = (row) => columns.map((column) => row[column])) => {
      const imported = [];
      for (const source of rows) {
        const values = convert(source);
        const markers = values.map((_, index) => `$${index + 1}`).join(",");
        try {
          const result = await client.query(`INSERT INTO ${table} (${columns.join(",")}) VALUES (${markers}) ON CONFLICT DO NOTHING`, values);
          imported.push({ id: source.id ?? source.user_id ?? source.token_hash, imported: result.rowCount === 1 });
        } catch (error) {
          report.failed.push({ table, key: String(source.id ?? source.user_id ?? "unknown"), error: error.code ?? "DATABASE_ERROR" });
          throw error;
        }
      }
      report.tables[table] = { source: rows.length, imported: imported.filter((row) => row.imported).length, skipped: imported.filter((row) => !row.imported).length };
    };

    await insertRows("users", ["id","name","username","email","avatar","bio","branch","year","password_salt","password_hash","created_at"], getRows("users"), (row) => [row.id,row.name,row.username,row.email,row.avatar,row.bio ?? "",row.branch ?? "Computer Science",row.year ?? "First year",row.password_salt,row.password_hash,stamp(row.created_at)]);
    await insertRows("sessions", ["token_hash","user_id","expires_at"], getRows("sessions"), (row) => [row.token_hash,row.user_id,stamp(row.expires_at)]);
    await insertRows("google_registrations", ["token_hash","email","name","expires_at"], getRows("google_registrations"), (row) => [row.token_hash,row.email,row.name,stamp(row.expires_at)]);
    await insertRows("connections", ["follower_id","followed_id","created_at"], getRows("connections"), (row) => [row.follower_id,row.followed_id,stamp(row.created_at)]);
    await insertRows("posts", ["id","user_id","caption","image","place","created_at"], getRows("posts"), (row) => [row.id,row.user_id,row.caption,row.image,row.place ?? "TIET Campus",stamp(row.created_at)]);
    await insertRows("post_likes", ["post_id","user_id","created_at"], getRows("post_likes"), (row) => [row.post_id,row.user_id,stamp(row.created_at)]);
    await insertRows("bookmarks", ["post_id","user_id","created_at"], getRows("bookmarks"), (row) => [row.post_id,row.user_id,stamp(row.created_at)]);
    await insertRows("archived_posts", ["post_id","user_id","created_at"], getRows("archived_posts"), (row) => [row.post_id,row.user_id,stamp(row.created_at)]);
    await insertRows("comments", ["id","post_id","user_id","parent_id","text","created_at","updated_at"], getRows("comments"), (row) => [row.id,row.post_id,row.user_id,row.parent_id ?? null,row.text,stamp(row.created_at),stamp(row.updated_at ?? row.created_at)]);
    await insertRows("conversations", ["id","name","created_by","created_at"], getRows("conversations"), (row) => [row.id,row.name,row.created_by,stamp(row.created_at)]);
    await insertRows("conversation_members", ["conversation_id","user_id","last_read_message_id"], getRows("conversation_members"), (row) => [row.conversation_id,row.user_id,row.last_read_message_id ?? 0]);
    await insertRows("messages", ["id","conversation_id","sender_id","text","image","created_at"], getRows("messages"), (row) => [row.id,row.conversation_id,row.sender_id,row.text ?? "",row.image ?? null,stamp(row.created_at)]);

    for (const table of ["posts","comments","conversations","messages"]) {
      const seq = await client.query(`SELECT COALESCE(MAX(id), 1) AS max_id FROM ${table}`);
      const sequenceName = `${table}_id_seq`;
      await client.query("SELECT setval($1::regclass, $2, true)", [sequenceName, Number(seq.rows[0].max_id)]);
    }
  });
  report.finishedAt = new Date().toISOString();
  report.integrity = await pool.query(`SELECT
    (SELECT count(*) FROM users) AS users,
    (SELECT count(*) FROM posts p LEFT JOIN users u ON u.id=p.user_id WHERE u.id IS NULL) AS posts_without_users,
    (SELECT count(*) FROM messages m LEFT JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=m.sender_id WHERE cm.user_id IS NULL) AS messages_from_nonmembers`);
  const reportPath = resolve(here, `../data/migration-report-${Date.now()}.json`);
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify({ ...report, integrity: report.integrity.rows[0] }, null, 2));
  process.stdout.write(`Import complete. Report: ${reportPath}\n${JSON.stringify({ tables: report.tables, integrity: report.integrity.rows[0], failed: report.failed.length }, null, 2)}\n`);
  if (Number(report.integrity.rows[0].posts_without_users) || Number(report.integrity.rows[0].messages_from_nonmembers)) process.exitCode = 2;
} finally {
  sqlite.close();
  await pool.end();
}
