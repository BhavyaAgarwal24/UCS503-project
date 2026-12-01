import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runMigrations } from "../src/migration-runner.js";

const migrationDirectory = join(dirname(fileURLToPath(import.meta.url)), "../database/migrations");
const clientFor = (pg) => ({
  async query(sql, params = []) {
    if (sql.trim().includes(";") && !params.length) {
      await pg.exec(sql);
      return { rows: [], rowCount: null };
    }
    const result = await pg.query(sql, params);
    return { rows: result.rows ?? [], rowCount: result.affectedRows ?? result.rows?.length ?? 0 };
  },
});

const database = new PGlite();
try {
  const client = clientFor(database);
  const applied = [];
  const first = await runMigrations(client, migrationDirectory, (name) => applied.push(name));
  const second = await runMigrations(client, migrationDirectory, (name) => applied.push(name));
  assert.equal(first.applied, 2, "schema migrations run once");
  assert.equal(second.applied, 2, "rerunning migrations leaves the applied migration count unchanged");
  assert.equal(applied.length, 2, "no migration repeats");
  const tables = await database.query("SELECT tablename FROM pg_tables WHERE schemaname='public'");
  assert.deepEqual(tables.rows.map((row) => row.tablename).sort(), [
    "users", "sessions", "password_reset_tokens", "google_registrations", "connections", "posts", "post_likes", "bookmarks", "archived_posts",
    "comments", "stories", "story_views", "story_highlights", "reels", "reel_likes", "reel_bookmarks", "reel_comments",
    "notifications", "conversations", "conversation_members", "messages", "user_settings", "media_migration_status", "schema_migrations",
  ].sort());
  process.stdout.write("PASS: migrations apply once and create every persistent data table.\n");

  await database.query(`INSERT INTO users(id,name,username,email,password_salt,password_hash)
    VALUES ('u1','Student One','studentone','one@example.test','salt','hash'),
           ('u2','Student Two','studenttwo','two@example.test','salt','hash')`);
  await database.query("INSERT INTO connections(follower_id,followed_id) VALUES('u1','u2')");
  await assert.rejects(database.query("INSERT INTO connections(follower_id,followed_id) VALUES('u1','u2')"));
  await assert.rejects(database.query("INSERT INTO connections(follower_id,followed_id) VALUES('u1','u1')"));
  const post = await database.query("INSERT INTO posts(user_id,caption,image) VALUES('u1','A sample post','/images/campus.webp') RETURNING id");
  await database.query("INSERT INTO post_likes(post_id,user_id) VALUES($1,'u2')", [post.rows[0].id]);
  await assert.rejects(database.query("INSERT INTO post_likes(post_id,user_id) VALUES($1,'u2')", [post.rows[0].id]));
  const story = await database.query("INSERT INTO stories(user_id,media_url,media_type) VALUES('u1','/images/campus.webp','image') RETURNING EXTRACT(EPOCH FROM (expires_at-created_at))/3600 AS lifetime");
  assert.equal(Number(story.rows[0].lifetime), 24);
  process.stdout.write("PASS: PostgreSQL enforces duplicate/self-connection constraints, unique likes, and 24-hour story expiry.\n");
} finally {
  await database.close();
}
