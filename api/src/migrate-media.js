import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 as cloudinary } from "cloudinary";
import { pool } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
const configured = ["CLOUDINARY_CLOUD_NAME","CLOUDINARY_API_KEY","CLOUDINARY_API_SECRET"].every((key) => process.env[key]);
if (!configured) throw new Error("Cloudinary migration requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET. No database records were changed.");
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });

const report = { startedAt: new Date().toISOString(), uploaded: [], failed: [] };
const targets = [
  { type: "avatar", table: "users", url: "avatar", publicId: "avatar_public_id", id: "id", folder: "titalks/avatars", resource: "image" },
  { type: "post", table: "posts", url: "image", publicId: "image_public_id", id: "id", folder: "titalks/posts", resource: "image" },
  { type: "message", table: "messages", url: "image", publicId: "image_public_id", id: "id", folder: "titalks/messages", resource: "image" },
  { type: "story", table: "stories", url: "media_url", publicId: "media_public_id", id: "id", folder: "titalks/stories", resource: "auto" },
  { type: "reel", table: "reels", url: "video_url", publicId: "video_public_id", id: "id", folder: "titalks/reels", resource: "video" },
];

try {
  for (const target of targets) {
    const rows = await pool.query(`SELECT ${target.id} AS id,${target.url} AS url FROM ${target.table} WHERE ${target.url} LIKE 'data:%' AND ${target.publicId} IS NULL ORDER BY ${target.id}`);
    for (const row of rows.rows) {
      try {
        if (!/^data:(image|video)\/(png|jpe?g|webp|gif|mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(row.url)) throw new Error("INVALID_MEDIA_DATA_URL");
        const uploaded = await cloudinary.uploader.upload(row.url, { folder: target.folder, resource_type: target.resource, unique_filename: true, use_filename: false });
        await pool.query(`UPDATE ${target.table} SET ${target.url}=$1,${target.publicId}=$2 WHERE ${target.id}=$3 AND ${target.url}=$4`, [uploaded.secure_url, uploaded.public_id, row.id, row.url]);
        await pool.query(`INSERT INTO media_migration_status(source_type,source_id,status,public_id) VALUES($1,$2,'complete',$3)
          ON CONFLICT(source_type,source_id) DO UPDATE SET status='complete',public_id=EXCLUDED.public_id,error_code=NULL,updated_at=now()`, [target.type, String(row.id), uploaded.public_id]);
        report.uploaded.push({ type: target.type, id: String(row.id), url: uploaded.secure_url });
      } catch (error) {
        const code = error.http_code ? `CLOUDINARY_${error.http_code}` : (error.message === "INVALID_MEDIA_DATA_URL" ? error.message : "UPLOAD_FAILED");
        await pool.query(`INSERT INTO media_migration_status(source_type,source_id,status,error_code) VALUES($1,$2,'failed',$3)
          ON CONFLICT(source_type,source_id) DO UPDATE SET status='failed',error_code=EXCLUDED.error_code,updated_at=now()`, [target.type,String(row.id),code]);
        report.failed.push({ type: target.type, id: String(row.id), code });
      }
    }
  }
  report.finishedAt = new Date().toISOString();
  const path = resolve(here, `../data/media-migration-report-${Date.now()}.json`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(report, null, 2));
  process.stdout.write(`Media migration uploaded ${report.uploaded.length}, failed ${report.failed.length}. Report: ${path}\n`);
  if (report.failed.length) process.exitCode = 1;
} finally {
  await pool.end();
}
