import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { v2 as cloudinary } from "cloudinary";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
import { pool, withTransaction } from "./db.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const port = Number(process.env.PORT ?? 3001);
const webOrigin = (process.env.FRONTEND_URL ?? process.env.WEB_ORIGIN ?? "http://localhost:5173").replace(/\/$/, "");
const allowedOrigins = new Set([webOrigin, ...(process.env.CORS_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean)]);
const origins = (process.env.NODE_ENV === "production" ? [...allowedOrigins] : [...allowedOrigins, "http://127.0.0.1:5173", "http://localhost:5173"]);
const cookieName = "titalks_session";
const stateCookie = "titalks_google_state";
const registrationCookie = "titalks_google_registration";
const secureCookie = process.env.NODE_ENV === "production";
const cookieSameSite = process.env.COOKIE_SAME_SITE ?? (process.env.NODE_ENV === "production" ? "none" : "lax");
const cookieOptions = { httpOnly: true, secure: secureCookie, sameSite: cookieSameSite, path: "/" };
const digest = (value) => createHash("sha256").update(value).digest("hex");
const cookie = (header, name) => header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
const fail = (res, status, message) => res.status(status).json({ error: message });
const text = (value, max = 4000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const configuredCloudinary = Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
if (process.env.NODE_ENV === "production") {
  const missing = ["FRONTEND_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
}
if (configuredCloudinary) cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(cors({ origin(origin, callback) {
  if (!origin || origins.includes(origin)) return callback(null, true);
  return callback(new Error("Origin is not allowed."));
}, credentials: true, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "X-CSRF-Token"] }));
app.use(express.json({ limit: "75mb" }));
app.use((req, res, next) => {
  if (!["POST", "PATCH", "DELETE"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !allowedOrigins.has(origin) && !(process.env.NODE_ENV !== "production" && origins.includes(origin))) return fail(res, 403, "Request origin is not allowed.");
  next();
});
app.use("/api/auth/login",rateLimit({windowMs:15*60_000,limit:30,standardHeaders:"draft-8",legacyHeaders:false}));
app.use("/api/auth/password-reset/request",rateLimit({windowMs:15*60_000,limit:5,standardHeaders:"draft-8",legacyHeaders:false}));
app.use("/api/auth/google",rateLimit({windowMs:15*60_000,limit:30,standardHeaders:"draft-8",legacyHeaders:false}));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false, skip: (req) => req.path === "/health" }));


const userSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().regex(/^@?[a-z0-9._]{3,30}$/i).transform((v) => v.replace(/^@/, "").toLowerCase()),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: z.string().min(8).max(256),
  branch: z.string().trim().max(100).optional(),
  year: z.string().trim().max(50).optional()
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().regex(/^@?[a-z0-9._]{3,30}$/i).transform((v) => v.replace(/^@/, "").toLowerCase()),
  bio: z.string().trim().max(150),
  avatar: z.string().max(10_000_000)
});


const sessionToken = (req) => cookie(req.headers.cookie, cookieName);
const issueSession = async (res, userId) => {
  const token = randomBytes(32).toString("base64url");
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')", [digest(token), userId]);
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
};
app.use(async (req, _res, next) => {
  try {
    const token = sessionToken(req);
    if (token) {
      const result = await pool.query(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
        WHERE s.token_hash=$1 AND s.expires_at>now()`, [digest(token)]);
      req.user = result.rows[0] ?? null;
    }
    next();
  } catch (error) { next(error); }
});
const requireUser = (req, res, next) => req.user ? next() : fail(res, 401, "Sign in to continue.");
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const toUser = (row) => row && ({ id: row.id, name: row.name, username: row.username, email: row.email ?? "", avatar: row.avatar, bio: row.bio, branch: row.branch, year: row.year, followers: Number(row.followers ?? 0), following: Number(row.following ?? 0) });
const userById = async (id, client = pool) => {
  const result = await client.query(`SELECT u.*, (SELECT count(*) FROM connections c WHERE c.followed_id=u.id) AS followers,
    (SELECT count(*) FROM connections c WHERE c.follower_id=u.id) AS following FROM users u WHERE u.id=$1`, [id]);
  return toUser(result.rows[0]);
};
const userByUsername = async (username) => {
  const result = await pool.query(`SELECT u.*, (SELECT count(*) FROM connections c WHERE c.followed_id=u.id) AS followers,
    (SELECT count(*) FROM connections c WHERE c.follower_id=u.id) AS following FROM users u WHERE lower(u.username)=lower($1)`, [username]);
  return result.rows[0] ? toUser({ ...result.rows[0], email: "" }) : null;
};
const safeError = (error) => {
  if (error?.code === "23505") return { status: 409, message: "That email or username is already registered." };
  if (error instanceof z.ZodError) return { status: 400, message: error.issues[0]?.message ?? "Invalid request." };
  if (error?.statusCode === 413 || error?.type === "entity.too.large") return { status: 413, message: "The uploaded file is too large." };
  if (error?.code === "MEDIA_NOT_CONFIGURED") return { status: 503, message: "Media uploads are not configured on this server." };
  return { status: 500, message: "The server could not complete this request." };
};
const stageError = (stage, error) => Object.assign(error instanceof Error ? error : new Error(String(error?.message ?? "Unknown error")), { stage, code: error?.code, http_code: error?.http_code });
const sanitizeMessage = (message) => {
  let value = String(message ?? "").slice(0, 300).replace(/data:[^;\s]+;base64,[A-Za-z0-9+/=]+/g, "[media]").replace(/https?:\/\/[^\s]*@[^\s]*/g, "[url]");
  for (const secret of [process.env.CLOUDINARY_API_SECRET, process.env.CLOUDINARY_API_KEY, process.env.DATABASE_URL]) if (secret) value = value.split(secret).join("[redacted]");
  return value;
};
const logStageFailure = (route, error) => error.statusCode < 500 ? undefined : console.error(JSON.stringify({ event: "request_stage_failed", route, stage: error.stage, name: error.name, code: error.code ?? error.http_code ?? null, message: sanitizeMessage(error.message) }));
const passwordDigest = (password, salt) => scryptSync(password, salt, 64).toString("hex");
const validPassword = (user, password) => {
  if (!user || typeof password !== "string") return false;
  const received = Buffer.from(passwordDigest(password, user.password_salt), "hex");
  const expected = Buffer.from(user.password_hash, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
};
const saveMedia = async (input, { folder, video = false } = {}) => {
  const value = typeof input === "string" ? input : "";
  if (value.length > 72_000_000) throw Object.assign(new Error("The uploaded file is too large."), { statusCode: 413 });
  const match = value.match(/^data:(image\/(?:png|jpe?g|webp|gif)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    if (/^https:\/\//.test(value) || /^\/(?:images|avatar-blank\.svg|pratham-ranka\.webp)/.test(value)) return { url: value, publicId: null, type: video ? "video" : "image" };
    throw Object.assign(new Error("Choose a supported image or video."), { statusCode: 400 });
  }
  const mediaType = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], "base64");
  const maxBytes = video ? 50 * 1024 * 1024 : 8 * 1024 * 1024;
  if (!bytes.length || bytes.length > maxBytes || (video !== mediaType.startsWith("video/"))) throw Object.assign(new Error(`Choose a ${video ? "video up to 50 MB" : "image up to 8 MB"}.`), { statusCode: 400 });
  if (!configuredCloudinary) {
    if (process.env.NODE_ENV === "production") throw Object.assign(new Error("Cloudinary is not configured."), { code: "MEDIA_NOT_CONFIGURED" });
    return { url: value, publicId: null, type: video ? "video" : "image" };
  }
  const uploaded = await cloudinary.uploader.upload(value, { folder, resource_type: video ? "video" : "image", unique_filename: true, use_filename: false });
  return { url: uploaded.secure_url, publicId: uploaded.public_id, type: video ? "video" : "image" };
};
const removeMedia = async (publicId, resourceType = "image") => {
  if (configuredCloudinary && publicId) await cloudinary.uploader.destroy(publicId, { resource_type: resourceType }).catch((error) => console.error(JSON.stringify({ event: "media_delete_failed", code: error.http_code ?? "UPLOAD_ERROR" })));
};
const notify = async (client, { recipientId, actorId, type, dedupeKey, postId = null, reelId = null, commentId = null }) => {
  if (!recipientId || recipientId === actorId) return;
  await client.query(`INSERT INTO notifications(recipient_id,actor_id,type,post_id,reel_id,comment_id,dedupe_key)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(recipient_id,dedupe_key) DO NOTHING`, [recipientId, actorId, type, postId, reelId, commentId, dedupeKey]);
};
const timeAgo = (value) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "Now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

app.get(["/health", "/api/health"], asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, database: "postgresql" });
}));
app.get("/api/auth/session", (req, res) => res.json({ user: req.user ? toUser(req.user) : null }));
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const email = text(req.body?.email, 254).toLowerCase();
  const result = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
  if (!validPassword(result.rows[0], req.body?.password)) return fail(res, 401, "Email or password is incorrect.");
  await issueSession(res, result.rows[0].id);
  res.json({ user: await userById(result.rows[0].id) });
}));
app.post("/api/auth/password-reset/request", asyncRoute(async (req, res) => {
  const email = text(req.body?.email,254).toLowerCase();
  const separator=email.indexOf("@");
  if(separator<1||separator!==email.lastIndexOf("@")||email.slice(separator)!=="@thapar.edu"||email.split("").some((character)=>character.charCodeAt(0)<=32)) return fail(res,400,"Use your official @thapar.edu email address.");
  if(process.env.NODE_ENV==="production") return fail(res,503,"Password recovery email is not configured on this server.");
  const user=await pool.query("SELECT id FROM users WHERE email=$1",[email]);
  if(!user.rowCount) return res.json({ok:true});
  const token=randomBytes(32).toString("base64url");
  await pool.query("DELETE FROM password_reset_tokens WHERE user_id=$1",[user.rows[0].id]);
  await pool.query("INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '15 minutes')",[digest(token),user.rows[0].id]);
  const resetUrl=new URL("/reset-password",webOrigin);resetUrl.searchParams.set("token",token);
  res.json({ok:true,resetUrl:resetUrl.toString()});
}));
app.post("/api/auth/password-reset/complete",asyncRoute(async(req,res)=>{
  const token=text(req.body?.token,256);const password=typeof req.body?.password==="string"?req.body.password:"";
  if(!token||password.length<8||password.length>256)return fail(res,400,"Use a reset link and a password with at least 8 characters.");
  const reset=await pool.query("SELECT user_id FROM password_reset_tokens WHERE token_hash=$1 AND expires_at>now()",[digest(token)]);
  if(!reset.rowCount)return fail(res,400,"This reset link is invalid or has expired. Request a new one.");
  const salt=randomBytes(16).toString("hex");
  await withTransaction(async(client)=>{await client.query("UPDATE users SET password_salt=$1,password_hash=$2 WHERE id=$3",[salt,passwordDigest(password,salt),reset.rows[0].user_id]);await client.query("DELETE FROM sessions WHERE user_id=$1",[reset.rows[0].user_id]);await client.query("DELETE FROM password_reset_tokens WHERE user_id=$1",[reset.rows[0].user_id]);});
  res.json({ok:true});
}));app.post("/api/auth/register", (_req, res) => fail(res, 403, "Complete Google verification before creating an account."));
app.post("/api/auth/logout", asyncRoute(async (req, res) => {
  const token = sessionToken(req);
  if (token) await pool.query("DELETE FROM sessions WHERE token_hash=$1", [digest(token)]);
  res.clearCookie(cookieName, { ...cookieOptions, maxAge: 0 });
  res.json({ ok: true });
}));

const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI ?? `${process.env.API_URL ?? "http://localhost:3001"}/api/auth/google/callback`;
app.get("/api/auth/google/register", (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return res.redirect(`${webOrigin}/?authError=google_not_configured`);
  const state = randomBytes(32).toString("base64url");
  res.cookie(stateCookie, state, { ...cookieOptions, maxAge: 10 * 60_000 });
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.search = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: googleRedirectUri, response_type: "code", scope: "openid email profile", state, hd: "thapar.edu", prompt: "select_account" }).toString();
  res.redirect(target.toString());
});
app.get("/api/auth/google/callback", asyncRoute(async (req, res) => {
  const state = cookie(req.headers.cookie, stateCookie);
  res.clearCookie(stateCookie, { ...cookieOptions, maxAge: 0 });
  const safeEqual = typeof req.query.state === "string" && typeof state === "string" && req.query.state.length === state.length && timingSafeEqual(Buffer.from(req.query.state), Buffer.from(state));
  if (req.query.error || !safeEqual || typeof req.query.code !== "string") return res.redirect(`${webOrigin}/?authError=google_failed`);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: req.query.code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirectUri, grant_type: "authorization_code" }) });
  if (!tokenResponse.ok) return res.redirect(`${webOrigin}/?authError=google_failed`);
  const tokens = await tokenResponse.json();
  const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  if (!profileResponse.ok) return res.redirect(`${webOrigin}/?authError=google_failed`);
  const profile = await profileResponse.json();
  const email = text(profile.email, 254).toLowerCase();
  if (profile.email_verified !== true || !/^[^\s@]+@thapar\.edu$/.test(email)) return res.redirect(`${webOrigin}/?authError=google_domain`);
  if ((await pool.query("SELECT 1 FROM users WHERE email=$1", [email])).rowCount) return res.redirect(`${webOrigin}/?authError=account_exists`);
  const value = randomBytes(32).toString("base64url");
  await pool.query("INSERT INTO google_registrations(token_hash,email,name,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')", [digest(value), email, text(profile.name, 80) || email.split("@")[0]]);
  res.cookie(registrationCookie, value, { ...cookieOptions, maxAge: 10 * 60_000 });
  res.redirect(`${webOrigin}/?google_registration=complete`);
}));
app.get("/api/auth/google/registration", asyncRoute(async (req, res) => {
  const value = cookie(req.headers.cookie, registrationCookie);
  const result = value && await pool.query("SELECT email,name FROM google_registrations WHERE token_hash=$1 AND expires_at>now()", [digest(value)]);
  if (!result?.rowCount) return fail(res, 401, "Google verification expired. Start Google sign-up again.");
  res.json(result.rows[0]);
}));
app.post("/api/auth/google/complete", asyncRoute(async (req, res) => {
  const value = cookie(req.headers.cookie, registrationCookie);
  const result = value && await pool.query("SELECT token_hash,email,name FROM google_registrations WHERE token_hash=$1 AND expires_at>now()", [digest(value)]);
  if (!result?.rowCount) return fail(res, 401, "Google verification expired. Start Google sign-up again.");
  const pending = result.rows[0];
  const username = text(req.body?.username, 30).replace(/^@/, "").toLowerCase();
  const password = req.body?.password;
  if (!/^[a-z0-9._]{3,30}$/.test(username)) return fail(res, 400, "Choose a valid username with at least 3 letters, numbers, dots, or underscores.");
  if (typeof password !== "string" || password.length < 8) return fail(res, 400, "Password must contain at least 8 characters.");
  const salt = randomBytes(16).toString("hex");
  const id = `user-${randomBytes(12).toString("hex")}`;
  await withTransaction(async (client) => {
    await client.query(`INSERT INTO users(id,name,username,email,avatar,bio,password_salt,password_hash)
      VALUES($1,$2,$3,$4,'/avatar-blank.svg','',$5,$6)`, [id, pending.name, username, pending.email, salt, passwordDigest(password, salt)]);
    await client.query("INSERT INTO user_settings(user_id) VALUES($1)", [id]);
    await client.query("DELETE FROM google_registrations WHERE token_hash=$1", [pending.token_hash]);
  });
  res.clearCookie(registrationCookie, { ...cookieOptions, maxAge: 0 });
  await issueSession(res, id);
  res.status(201).json({ user: await userById(id) });
}));

app.get("/api/users/:username", asyncRoute(async (req, res) => {
  const user = await userByUsername(req.params.username);
  if (!user) return fail(res, 404, "That profile could not be found.");
  res.json({ user });
}));
app.get("/api/users", requireUser, asyncRoute(async (req, res) => {
  const search = text(req.query.search, 100);
  const result = search
    ? await pool.query(`SELECT u.*, (SELECT count(*) FROM connections c WHERE c.followed_id=u.id) followers,
      (SELECT count(*) FROM connections c WHERE c.follower_id=u.id) following FROM users u
      WHERE u.id<>$1 AND (u.name ILIKE $2 OR u.username ILIKE $2 OR u.branch ILIKE $2) ORDER BY u.name LIMIT 100`, [req.user.id, `%${search}%`])
    : await pool.query(`SELECT u.*, (SELECT count(*) FROM connections c WHERE c.followed_id=u.id) followers,
      (SELECT count(*) FROM connections c WHERE c.follower_id=u.id) following FROM users u WHERE u.id<>$1 ORDER BY u.name LIMIT 100`, [req.user.id]);
  res.json({ users: result.rows.map((row) => toUser({ ...row, email: "" })) });
}));
app.patch("/api/profile", requireUser, asyncRoute(async (req, res) => {
  const data = profileSchema.parse(req.body);
  const avatar = await saveMedia(data.avatar, { folder: "titalks/avatars" });
  const result = await pool.query(`UPDATE users SET name=$1,username=$2,bio=$3,avatar=$4,avatar_public_id=$5
    WHERE id=$6 RETURNING id`, [data.name, data.username, data.bio, avatar.url, avatar.publicId, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "Profile not found.");
  if (req.user.avatar_public_id && req.user.avatar_public_id !== avatar.publicId) await removeMedia(req.user.avatar_public_id);
  res.json({ user: await userById(req.user.id) });
}));
app.get("/api/connections", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("SELECT u.username FROM connections c JOIN users u ON u.id=c.followed_id WHERE c.follower_id=$1 ORDER BY u.username", [req.user.id]);
  res.json({ usernames: result.rows.map((row) => row.username) });
}));
app.get("/api/users/:username/connections", requireUser, asyncRoute(async (req, res) => {
  const type = req.query.type === "followers" ? "followers" : "following";
  const column = type === "followers" ? "follower_id" : "followed_id";
  const condition = type === "followers" ? "c.followed_id" : "c.follower_id";
  const target = await pool.query(`SELECT id FROM users WHERE lower(username)=lower($1)`, [req.params.username]);
  if (!target.rowCount) return fail(res, 404, "That profile could not be found.");
  const rows = await pool.query(`SELECT u.*, (SELECT count(*) FROM connections WHERE followed_id=u.id) followers,
    (SELECT count(*) FROM connections WHERE follower_id=u.id) following FROM connections c JOIN users u ON u.id=c.${column}
    WHERE ${condition}=$1 ORDER BY u.username`, [target.rows[0].id]);
  res.json({ users: rows.rows.map((row) => toUser({ ...row, email: "" })) });
}));
app.post("/api/users/:username/connect", requireUser, asyncRoute(async (req, res) => {
  const target = await pool.query("SELECT id FROM users WHERE lower(username)=lower($1)", [req.params.username]);
  if (!target.rowCount) return fail(res, 404, "That account is not available to connect.");
  const targetId = target.rows[0].id;
  if (targetId === req.user.id) return fail(res, 400, "You cannot connect to your own account.");
  const result = await withTransaction(async (client) => {
    const deleted = await client.query("DELETE FROM connections WHERE follower_id=$1 AND followed_id=$2 RETURNING follower_id", [req.user.id, targetId]);
    const connected = deleted.rowCount === 0;
    if (connected) {
      await client.query("INSERT INTO connections(follower_id,followed_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [req.user.id, targetId]);
      await notify(client, { recipientId: targetId, actorId: req.user.id, type: "follow", dedupeKey: `follow:${req.user.id}` });
    } else {
      await client.query("DELETE FROM notifications WHERE recipient_id=$1 AND actor_id=$2 AND type='follow' AND dedupe_key=$3", [targetId, req.user.id, `follow:${req.user.id}`]);
    }
    return { connected, user: await userById(req.user.id, client), target: await userById(targetId, client) };
  });
  res.json(result);
}));

const postQuery = `SELECT p.id,p.user_id,p.caption,p.image,p.place,p.created_at,u.name author,u.username handle,u.avatar,u.branch,u.year,
  (SELECT count(*) FROM post_likes l WHERE l.post_id=p.id) likes,
  (SELECT count(*) FROM comments c WHERE c.post_id=p.id) comments,
  EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$1) liked,
  EXISTS(SELECT 1 FROM bookmarks b WHERE b.post_id=p.id AND b.user_id=$1) saved
  FROM posts p JOIN users u ON u.id=p.user_id`;
const toPost = (row) => ({ id: Number(row.id), author: row.author, handle: row.handle, avatar: row.avatar, image: row.image, place: row.place, time: timeAgo(row.created_at), caption: row.caption, likes: Number(row.likes), comments: Number(row.comments), tags: [], authorType: "student", context: `${row.branch} · ${row.year}`, liked: Boolean(row.liked), saved: Boolean(row.saved) });
app.get("/api/posts/feed", asyncRoute(async (req, res) => {
  const userId = req.user?.id ?? "";
  const rows = await pool.query(`${postQuery} WHERE NOT EXISTS(SELECT 1 FROM archived_posts a WHERE a.post_id=p.id AND a.user_id=$1) ORDER BY p.created_at DESC LIMIT 100`, [userId]);
  res.json({ posts: rows.rows.map(toPost) });
}));
app.post("/api/posts", requireUser, asyncRoute(async (req, res) => {
  const caption = text(req.body?.caption, 2200);
  if (!caption) return fail(res, 400, "Write a caption before sharing.");
  const image = await saveMedia(req.body?.image, { folder: "titalks/posts" });
  const result = await pool.query("INSERT INTO posts(user_id,caption,image,image_public_id) VALUES($1,$2,$3,$4) RETURNING id", [req.user.id, caption, image.url, image.publicId]);
  const post = await pool.query(`${postQuery} WHERE p.id=$2`, [req.user.id, result.rows[0].id]);
  res.status(201).json({ post: toPost(post.rows[0]) });
}));
app.patch("/api/posts/:id", requireUser, asyncRoute(async (req, res) => {
  const caption = text(req.body?.caption, 2200);
  const result = await pool.query("UPDATE posts SET caption=$1 WHERE id=$2 AND user_id=$3 RETURNING id", [caption, req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That post could not be found.");
  const row = await pool.query(`${postQuery} WHERE p.id=$2`, [req.user.id, req.params.id]);
  res.json({ post: toPost(row.rows[0]) });
}));
app.delete("/api/posts/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("DELETE FROM posts WHERE id=$1 AND user_id=$2 RETURNING image_public_id", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That post could not be found.");
  await removeMedia(result.rows[0].image_public_id);
  res.json({ ok: true });
}));
app.post("/api/posts/:id/like", requireUser, asyncRoute(async (req, res) => {
  const result = await withTransaction(async (client) => {
    const post = await client.query("SELECT user_id FROM posts WHERE id=$1", [req.params.id]);
    if (!post.rowCount) return null;
    const inserted = await client.query("INSERT INTO post_likes(post_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING post_id", [req.params.id, req.user.id]);
    if (inserted.rowCount) await notify(client, { recipientId: post.rows[0].user_id, actorId: req.user.id, type: "like", dedupeKey: `post-like:${req.user.id}:${req.params.id}`, postId: req.params.id });
    const count = await client.query("SELECT count(*) AS count FROM post_likes WHERE post_id=$1", [req.params.id]);
    return { liked: true, likes: Number(count.rows[0].count) };
  });
  if (!result) return fail(res, 404, "That post could not be found.");
  res.json(result);
}));
app.delete("/api/posts/:id/like", requireUser, asyncRoute(async (req, res) => {
  const post = await pool.query("SELECT id FROM posts WHERE id=$1", [req.params.id]);
  if (!post.rowCount) return fail(res, 404, "That post could not be found.");
  await pool.query("DELETE FROM post_likes WHERE post_id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  await pool.query("DELETE FROM notifications WHERE recipient_id=(SELECT user_id FROM posts WHERE id=$1) AND actor_id=$2 AND type='like' AND post_id=$1", [req.params.id, req.user.id]);
  const count = await pool.query("SELECT count(*) AS count FROM post_likes WHERE post_id=$1", [req.params.id]);
  res.json({ liked: false, likes: Number(count.rows[0].count) });
}));
app.get("/api/posts/:id/likes", asyncRoute(async (req, res) => {
  const rows = await pool.query("SELECT u.username,u.name,u.avatar FROM post_likes l JOIN users u ON u.id=l.user_id WHERE l.post_id=$1 ORDER BY l.created_at DESC", [req.params.id]);
  res.json({ users: rows.rows });
}));
const togglePostCollection = (table, add) => asyncRoute(async (req, res) => {
  const post = await pool.query("SELECT user_id FROM posts WHERE id=$1", [req.params.id]);
  if (!post.rowCount) return fail(res, 404, "That post could not be found.");
  if (table === "archived_posts" && post.rows[0].user_id !== req.user.id) return fail(res, 403, "Only the post author can archive this post.");
  if (add) await pool.query(`INSERT INTO ${table}(post_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, [req.params.id, req.user.id]);
  else await pool.query(`DELETE FROM ${table} WHERE post_id=$1 AND user_id=$2`, [req.params.id, req.user.id]);
  res.json({ active: add });
});
app.post("/api/posts/:id/bookmark", requireUser, togglePostCollection("bookmarks", true));
app.delete("/api/posts/:id/bookmark", requireUser, togglePostCollection("bookmarks", false));
app.post("/api/posts/:id/archive", requireUser, togglePostCollection("archived_posts", true));
app.delete("/api/posts/:id/archive", requireUser, togglePostCollection("archived_posts", false));
for (const [route, table] of [["saved", "bookmarks"], ["archived", "archived_posts"]]) {
  app.get(`/api/posts/${route}`, requireUser, asyncRoute(async (req, res) => {
    const rows = await pool.query(`${postQuery} JOIN ${table} x ON x.post_id=p.id AND x.user_id=$2 ORDER BY x.created_at DESC`, [req.user.id, req.user.id]);
    res.json({ posts: rows.rows.map(toPost) });
  }));
}
app.get("/api/posts/:id/comments", asyncRoute(async (req, res) => {
  const post = await pool.query("SELECT 1 FROM posts WHERE id=$1", [req.params.id]);
  if (!post.rowCount) return fail(res, 404, "That post could not be found.");
  const result = await pool.query(`SELECT c.id,c.post_id,c.parent_id,c.text,c.created_at,u.id user_id,u.name,u.username,u.avatar
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=$1 ORDER BY c.created_at`, [req.params.id]);
  res.json({ comments: result.rows.map((row) => ({ id: Number(row.id), postId: Number(row.post_id), parentId: row.parent_id ? Number(row.parent_id) : null, text: row.text, time: timeAgo(row.created_at), author: { id: row.user_id, name: row.name, username: row.username, avatar: row.avatar } })) });
}));
app.post("/api/posts/:id/comments", requireUser, asyncRoute(async (req, res) => {
  const body = z.object({ text: z.string().trim().min(1).max(2000), parentId: z.number().int().positive().nullable().optional() }).parse(req.body);
  const post = await pool.query("SELECT user_id FROM posts WHERE id=$1", [req.params.id]);
  if (!post.rowCount) return fail(res, 404, "That post could not be found.");
  if (body.parentId) {
    const parent = await pool.query("SELECT user_id FROM comments WHERE id=$1 AND post_id=$2", [body.parentId, req.params.id]);
    if (!parent.rowCount) return fail(res, 400, "Reply target does not belong to this post.");
  }
  const result = await withTransaction(async (client) => {
    const created = await client.query("INSERT INTO comments(post_id,user_id,parent_id,text) VALUES($1,$2,$3,$4) RETURNING *", [req.params.id, req.user.id, body.parentId ?? null, body.text]);
    const comment = created.rows[0];
    await notify(client, { recipientId: body.parentId ? (await client.query("SELECT user_id FROM comments WHERE id=$1", [body.parentId])).rows[0].user_id : post.rows[0].user_id, actorId: req.user.id, type: body.parentId ? "reply" : "comment", dedupeKey: `comment:${comment.id}`, postId: req.params.id, commentId: comment.id });
    const author = await client.query("SELECT id,name,username,avatar FROM users WHERE id=$1", [req.user.id]);
    return { id: Number(comment.id), postId: Number(comment.post_id), parentId: comment.parent_id ? Number(comment.parent_id) : null, text: comment.text, time: "Now", author: author.rows[0] };
  });
  res.status(201).json({ comment: result });
}));
app.patch("/api/comments/:id", requireUser, asyncRoute(async (req, res) => {
  const body = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
  const result = await pool.query("UPDATE comments SET text=$1,updated_at=now() WHERE id=$2 AND user_id=$3 RETURNING id,post_id,parent_id,text,created_at", [body.text, req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That comment could not be found.");
  res.json({ comment: { ...result.rows[0], id: Number(result.rows[0].id), postId: Number(result.rows[0].post_id), parentId: result.rows[0].parent_id ? Number(result.rows[0].parent_id) : null, time: timeAgo(result.rows[0].created_at) } });
}));
app.delete("/api/comments/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("DELETE FROM comments WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That comment could not be found.");
  res.json({ ok: true });
}));

const storyShape = (row) => ({ id: Number(row.id), name: row.username, username: row.username, avatar: row.avatar ?? "/avatar-blank.svg", image: row.media_url, mediaType: row.media_type, mine: Boolean(row.mine), own: Boolean(row.mine), viewed: Boolean(row.viewed), views: Number(row.views ?? 0), highlighted: Boolean(row.highlighted), createdAt: row.created_at, expiresAt: row.expires_at });
app.post("/api/stories", requireUser, asyncRoute(async (req, res) => {
  const isVideo = req.body?.mediaType === "video";
  let media;
  try { media = await saveMedia(req.body?.image, { folder: "titalks/stories", video: isVideo }); }
  catch (error) { const staged = stageError("cloudinary_upload", error); logStageFailure("POST /api/stories", staged); throw staged; }
  let result;
  try {
    result = await pool.query(`INSERT INTO stories(user_id,media_url,media_public_id,media_type)
    VALUES($1,$2,$3,$4) RETURNING *`, [req.user.id, media.url, media.publicId, media.type]);
  } catch (error) { const staged = stageError("postgres_insert", error); logStageFailure("POST /api/stories", staged); throw staged; }
  res.status(201).json({ story: storyShape({ ...result.rows[0], username: req.user.username, avatar: req.user.avatar, mine: true }) });
}));
app.get("/api/stories/feed", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query(`SELECT s.*,u.username,u.avatar,
    (s.user_id=$1) mine, EXISTS(SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=$1) viewed,
    (SELECT count(*) FROM story_views v WHERE v.story_id=s.id) views,
    EXISTS(SELECT 1 FROM story_highlights h WHERE h.story_id=s.id AND h.user_id=$1) highlighted
    FROM stories s JOIN users u ON u.id=s.user_id WHERE s.expires_at>now() ORDER BY s.created_at DESC LIMIT 300`, [req.user.id]);
  res.json({ stories: result.rows.map(storyShape) });
}));
app.get("/api/stories/highlights", requireUser, asyncRoute(async (req, res) => {
  const rows = await pool.query(`SELECT s.*,u.username,u.avatar,true mine,false viewed,0 views,true highlighted FROM story_highlights h
    JOIN stories s ON s.id=h.story_id JOIN users u ON u.id=s.user_id WHERE h.user_id=$1 ORDER BY h.position,h.created_at`, [req.user.id]);
  res.json({ stories: rows.rows.map(storyShape) });
}));
app.get("/api/stories/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query(`SELECT s.*,u.username,u.avatar,(s.user_id=$2) mine,
    EXISTS(SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=$2) viewed,
    (SELECT count(*) FROM story_views v WHERE v.story_id=s.id) views,
    EXISTS(SELECT 1 FROM story_highlights h WHERE h.story_id=s.id AND h.user_id=$2) highlighted
    FROM stories s JOIN users u ON u.id=s.user_id WHERE s.id=$1 AND s.expires_at>now()`, [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That story has expired or could not be found.");
  res.json({ story: storyShape(result.rows[0]) });
}));
app.patch("/api/stories/:id", requireUser, asyncRoute(async (req, res) => {
  const story = await pool.query("SELECT media_public_id,media_type FROM stories WHERE id=$1 AND user_id=$2 AND expires_at>now()", [req.params.id,req.user.id]);
  if (!story.rowCount) return fail(res, 404, "That story could not be found.");
  const isVideo = req.body?.mediaType === "video";
  const media = await saveMedia(req.body?.image, { folder: "titalks/stories", video: isVideo });
  const updated = await pool.query("UPDATE stories SET media_url=$1,media_public_id=$2,media_type=$3 WHERE id=$4 RETURNING *", [media.url,media.publicId,media.type,req.params.id]);
  await removeMedia(story.rows[0].media_public_id, story.rows[0].media_type === "video" ? "video" : "image");
  res.json({ story: storyShape({ ...updated.rows[0], username: req.user.username, avatar: req.user.avatar, mine: true }) });
}));
app.delete("/api/stories/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("DELETE FROM stories WHERE id=$1 AND user_id=$2 RETURNING media_public_id,media_type", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That story could not be found.");
  await removeMedia(result.rows[0].media_public_id, result.rows[0].media_type === "video" ? "video" : "image");
  res.json({ ok: true });
}));
app.post("/api/stories/:id/view", requireUser, asyncRoute(async (req, res) => {
  const story = await pool.query("SELECT user_id FROM stories WHERE id=$1 AND expires_at>now()", [req.params.id]);
  if (!story.rowCount) return fail(res, 404, "That story has expired or could not be found.");
  if (story.rows[0].user_id !== req.user.id) await pool.query("INSERT INTO story_views(story_id,viewer_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [req.params.id, req.user.id]);
  const views = await pool.query("SELECT count(*) count FROM story_views WHERE story_id=$1", [req.params.id]);
  res.json({ viewed: true, views: Number(views.rows[0].count) });
}));
app.get("/api/stories/:id/views", requireUser, asyncRoute(async (req, res) => {
  const story = await pool.query("SELECT user_id FROM stories WHERE id=$1", [req.params.id]);
  if (!story.rowCount) return fail(res, 404, "That story could not be found.");
  if (story.rows[0].user_id !== req.user.id) return fail(res, 403, "Only the story owner can see its viewers.");
  const rows = await pool.query("SELECT u.id,u.name,u.username,u.avatar,v.viewed_at FROM story_views v JOIN users u ON u.id=v.viewer_id WHERE v.story_id=$1 ORDER BY v.viewed_at DESC", [req.params.id]);
  res.json({ viewers: rows.rows });
}));
app.post("/api/stories/:id/highlight", requireUser, asyncRoute(async (req, res) => {
  const story = await pool.query("SELECT id FROM stories WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  if (!story.rowCount) return fail(res, 404, "Only your own stories can be highlighted.");
  await pool.query("INSERT INTO story_highlights(user_id,story_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [req.user.id, req.params.id]);
  res.json({ highlighted: true });
}));
app.delete("/api/stories/:id/highlight", requireUser, asyncRoute(async (req, res) => {
  await pool.query("DELETE FROM story_highlights WHERE user_id=$1 AND story_id=$2", [req.user.id, req.params.id]);
  res.json({ highlighted: false });
}));
const reelShape = (row) => ({ id: Number(row.id), creator: row.username, avatar: row.avatar, video: row.video_url, image: row.thumbnail_url, caption: row.caption, likes: String(row.likes ?? 0), comments: String(row.comments ?? 0), audio: row.audio, liked: Boolean(row.liked), saved: Boolean(row.saved), createdAt: row.created_at });
const reelQuery = `SELECT r.*,u.username,u.avatar,
  (SELECT count(*) FROM reel_likes l WHERE l.reel_id=r.id) likes,
  (SELECT count(*) FROM reel_comments c WHERE c.reel_id=r.id) comments,
  EXISTS(SELECT 1 FROM reel_likes l WHERE l.reel_id=r.id AND l.user_id=$1) liked,
  EXISTS(SELECT 1 FROM reel_bookmarks b WHERE b.reel_id=r.id AND b.user_id=$1) saved FROM reels r JOIN users u ON u.id=r.user_id`;
app.post("/api/reels", requireUser, asyncRoute(async (req, res) => {
  const caption = text(req.body?.caption, 2200);
  const media = await saveMedia(req.body?.video, { folder: "titalks/reels", video: true });
  const thumbnail = req.body?.thumbnail ? await saveMedia(req.body.thumbnail, { folder: "titalks/reels/thumbnails" }) : { url: media.url.replace(/\.mp4(?:\?.*)?$/i, ".jpg"), publicId: null };
  const result = await pool.query(`INSERT INTO reels(user_id,caption,video_url,video_public_id,thumbnail_url,thumbnail_public_id,audio)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [req.user.id, caption, media.url, media.publicId, thumbnail.url, thumbnail.publicId, text(req.body?.audio, 100) || "Original audio"]);
  const row = await pool.query(`${reelQuery} WHERE r.id=$2`, [req.user.id, result.rows[0].id]);
  res.status(201).json({ reel: reelShape(row.rows[0]) });
}));
app.get("/api/reels", asyncRoute(async (req, res) => {
  const cursor = Number.parseInt(req.query.cursor, 10);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const userId = req.user?.id ?? "";
  const rows = await pool.query(`${reelQuery} ${Number.isFinite(cursor) ? "WHERE r.id<$2" : ""} ORDER BY r.id DESC LIMIT $${Number.isFinite(cursor) ? 3 : 2}`,
    Number.isFinite(cursor) ? [userId, cursor, limit] : [userId, limit]);
  res.json({ reels: rows.rows.map(reelShape), nextCursor: rows.rowCount === limit ? rows.rows.at(-1).id : null });
}));
app.get("/api/reels/:id", asyncRoute(async (req, res) => {
  const row = await pool.query(`${reelQuery} WHERE r.id=$2`, [req.user?.id ?? "", req.params.id]);
  if (!row.rowCount) return fail(res, 404, "That reel could not be found.");
  res.json({ reel: reelShape(row.rows[0]) });
}));
app.patch("/api/reels/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("UPDATE reels SET caption=$1,updated_at=now() WHERE id=$2 AND user_id=$3 RETURNING id", [text(req.body?.caption, 2200), req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That reel could not be found.");
  const row = await pool.query(`${reelQuery} WHERE r.id=$2`, [req.user.id, req.params.id]);
  res.json({ reel: reelShape(row.rows[0]) });
}));
app.delete("/api/reels/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("DELETE FROM reels WHERE id=$1 AND user_id=$2 RETURNING video_public_id,thumbnail_public_id", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That reel could not be found.");
  await Promise.all([removeMedia(result.rows[0].video_public_id, "video"), removeMedia(result.rows[0].thumbnail_public_id)]);
  res.json({ ok: true });
}));
app.post("/api/reels/:id/like", requireUser, asyncRoute(async (req, res) => {
  const reel = await pool.query("SELECT user_id FROM reels WHERE id=$1", [req.params.id]);
  if (!reel.rowCount) return fail(res, 404, "That reel could not be found.");
  await withTransaction(async (client) => {
    const result = await client.query("INSERT INTO reel_likes(reel_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING reel_id", [req.params.id, req.user.id]);
    if (result.rowCount) await notify(client, { recipientId: reel.rows[0].user_id, actorId: req.user.id, type: "reel_like", dedupeKey: `reel-like:${req.user.id}:${req.params.id}`, reelId: req.params.id });
  });
  const count = await pool.query("SELECT count(*) count FROM reel_likes WHERE reel_id=$1", [req.params.id]);
  res.json({ liked: true, likes: Number(count.rows[0].count) });
}));
app.delete("/api/reels/:id/like", requireUser, asyncRoute(async (req, res) => {
  await pool.query("DELETE FROM reel_likes WHERE reel_id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  await pool.query("DELETE FROM notifications WHERE recipient_id=(SELECT user_id FROM reels WHERE id=$1) AND actor_id=$2 AND type='reel_like' AND reel_id=$1", [req.params.id, req.user.id]);
  const count = await pool.query("SELECT count(*) count FROM reel_likes WHERE reel_id=$1", [req.params.id]);
  res.json({ liked: false, likes: Number(count.rows[0].count) });
}));
app.post("/api/reels/:id/bookmark", requireUser, asyncRoute(async (req, res) => {
  const exists = await pool.query("SELECT 1 FROM reels WHERE id=$1", [req.params.id]);
  if (!exists.rowCount) return fail(res, 404, "That reel could not be found.");
  await pool.query("INSERT INTO reel_bookmarks(reel_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [req.params.id,req.user.id]);
  res.json({ active: true });
}));
app.delete("/api/reels/:id/bookmark", requireUser, asyncRoute(async (req, res) => {
  await pool.query("DELETE FROM reel_bookmarks WHERE reel_id=$1 AND user_id=$2", [req.params.id,req.user.id]);
  res.json({ active: false });
}));
app.get("/api/reels/:id/comments", asyncRoute(async (req, res) => {
  const rows = await pool.query("SELECT c.id,c.text,c.created_at,u.id user_id,u.name,u.username,u.avatar FROM reel_comments c JOIN users u ON u.id=c.user_id WHERE c.reel_id=$1 ORDER BY c.created_at", [req.params.id]);
  res.json({ comments: rows.rows.map((row) => ({ id: Number(row.id), text: row.text, time: timeAgo(row.created_at), author: { id: row.user_id, name: row.name, username: row.username, avatar: row.avatar } })) });
}));
app.post("/api/reels/:id/comments", requireUser, asyncRoute(async (req, res) => {
  const body = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
  const reel = await pool.query("SELECT user_id FROM reels WHERE id=$1", [req.params.id]);
  if (!reel.rowCount) return fail(res, 404, "That reel could not be found.");
  const comment = await withTransaction(async (client) => {
    const row = await client.query("INSERT INTO reel_comments(reel_id,user_id,text) VALUES($1,$2,$3) RETURNING *", [req.params.id, req.user.id, body.text]);
    await notify(client, { recipientId: reel.rows[0].user_id, actorId: req.user.id, type: "reel_comment", dedupeKey: `reel-comment:${row.rows[0].id}`, reelId: req.params.id });
    const actor = (await client.query("SELECT id,name,username,avatar FROM users WHERE id=$1", [req.user.id])).rows[0];
    return { id: Number(row.rows[0].id), text: row.rows[0].text, time: "Now", author: actor };
  });
  res.status(201).json({ comment });
}));

app.get("/api/notifications", requireUser, asyncRoute(async (req, res) => {
  const rows = await pool.query(`SELECT n.*,actor.name actor_name,actor.username actor_username,actor.avatar actor_avatar,
    p.image post_image,r.thumbnail_url reel_image FROM notifications n
    LEFT JOIN users actor ON actor.id=n.actor_id LEFT JOIN posts p ON p.id=n.post_id LEFT JOIN reels r ON r.id=n.reel_id
    WHERE n.recipient_id=$1 ORDER BY n.created_at DESC LIMIT 100`, [req.user.id]);
  const labels = { follow: "connected with you", like: "liked your post", comment: "commented on your post", reply: "replied to your comment", reel_like: "liked your reel", reel_comment: "commented on your reel" };
  res.json({ notifications: rows.rows.map((row) => ({ id: Number(row.id), user: row.actor_name ?? "Former member", username: row.actor_username, avatar: row.actor_avatar ?? "/avatar-blank.svg", text: labels[row.type], time: timeAgo(row.created_at), image: row.post_image ?? row.reel_image ?? undefined, follow: row.type === "follow", read: Boolean(row.read_at), type: row.type, postId: row.post_id ? Number(row.post_id) : undefined, reelId: row.reel_id ? Number(row.reel_id) : undefined })) });
}));
app.get("/api/notifications/unread-count", requireUser, asyncRoute(async (req, res) => {
  const row = await pool.query("SELECT count(*) count FROM notifications WHERE recipient_id=$1 AND read_at IS NULL", [req.user.id]);
  res.json({ count: Number(row.rows[0].count) });
}));
app.patch("/api/notifications/read-all", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("UPDATE notifications SET read_at=now() WHERE recipient_id=$1 AND read_at IS NULL", [req.user.id]);
  res.json({ updated: result.rowCount });
}));
app.patch("/api/notifications/:id/read", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("UPDATE notifications SET read_at=now() WHERE id=$1 AND recipient_id=$2 RETURNING id", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That notification could not be found.");
  res.json({ ok: true });
}));
app.delete("/api/notifications/:id", requireUser, asyncRoute(async (req, res) => {
  const result = await pool.query("DELETE FROM notifications WHERE id=$1 AND recipient_id=$2 RETURNING id", [req.params.id, req.user.id]);
  if (!result.rowCount) return fail(res, 404, "That notification could not be found.");
  res.json({ ok: true });
}));

const buildConversation = async (row, currentUserId) => {
  const members = await pool.query(`SELECT u.id,u.name,u.username,u.avatar FROM conversation_members cm
    JOIN users u ON u.id=cm.user_id WHERE cm.conversation_id=$1 ORDER BY u.name`, [row.id]);
  const otherMembers = members.rows.filter((member) => member.id !== currentUserId);
  const last = await pool.query("SELECT text,image,created_at FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [row.id]);
  const unread = await pool.query(`SELECT count(*) count FROM messages m JOIN conversation_members cm ON cm.conversation_id=m.conversation_id
    WHERE cm.conversation_id=$1 AND cm.user_id=$2 AND m.sender_id<>$2 AND m.id>cm.last_read_message_id`, [row.id, currentUserId]);
  const group = members.rows.length > 2;
  const peer = otherMembers[0];
  return { id: Number(row.id), name: group ? row.name : peer?.name ?? "Conversation", username: group ? "group" : peer?.username ?? "unknown", avatar: group ? "/images/team.webp" : peer?.avatar ?? "/avatar-blank.svg", lastMessage: last.rows[0] ? (last.rows[0].image ? "Photo" : last.rows[0].text) : "Start a conversation", time: last.rows[0] ? timeAgo(last.rows[0].created_at) : "now", unread: Number(unread.rows[0].count) > 0, group, messages: [] };
};
app.get("/api/conversations", requireUser, asyncRoute(async (req, res) => {
  const rows = await pool.query(`SELECT c.* FROM conversations c JOIN conversation_members cm ON cm.conversation_id=c.id
    WHERE cm.user_id=$1 ORDER BY COALESCE((SELECT max(m.id) FROM messages m WHERE m.conversation_id=c.id),c.id) DESC`, [req.user.id]);
  res.json({ conversations: await Promise.all(rows.rows.map((row) => buildConversation(row, req.user.id))) });
}));
app.post("/api/conversations", requireUser, asyncRoute(async (req, res) => {
  const usernames = Array.isArray(req.body?.usernames) ? [...new Set(req.body.usernames.filter((item) => typeof item === "string").map((item) => item.trim().replace(/^@/, "").toLowerCase()))] : [];
  if (!usernames.length || usernames.length > 19) return fail(res, 400, "Choose between 1 and 19 people to start a conversation.");
  const users = await pool.query("SELECT id FROM users WHERE lower(username)=ANY($1::text[])", [usernames]);
  if (users.rowCount !== usernames.length) return fail(res, 404, "One or more accounts could not be found.");
  if (users.rows.some((item) => item.id === req.user.id)) return fail(res, 400, "You cannot start a conversation with yourself.");
  const memberIds = [...new Set([req.user.id, ...users.rows.map((item) => item.id)])].sort();
  const group = memberIds.length > 2;
  const conversation = await withTransaction(async (client) => {
    if (!group) {
      const existing = await client.query(`SELECT c.* FROM conversations c JOIN conversation_members cm ON cm.conversation_id=c.id
        WHERE cm.user_id=$1 AND c.name IS NULL AND (SELECT count(*) FROM conversation_members x WHERE x.conversation_id=c.id)=2
        AND EXISTS(SELECT 1 FROM conversation_members x WHERE x.conversation_id=c.id AND x.user_id=$2) LIMIT 1`, [memberIds[0], memberIds[1]]);
      if (existing.rowCount) return existing.rows[0];
    }
    const name = group ? text(req.body?.name, 80) || "TIET group" : null;
    const created = await client.query("INSERT INTO conversations(name,created_by) VALUES($1,$2) RETURNING *", [name, req.user.id]);
    for (const memberId of memberIds) await client.query("INSERT INTO conversation_members(conversation_id,user_id) VALUES($1,$2)", [created.rows[0].id, memberId]);
    return created.rows[0];
  });
  res.status(201).json({ conversation: await buildConversation(conversation, req.user.id) });
}));
app.get("/api/conversations/:id/messages", requireUser, asyncRoute(async (req, res) => {
  const membership = await pool.query("SELECT last_read_message_id FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  if (!membership.rowCount) return fail(res, 404, "Conversation not found.");
  const rows = await pool.query(`SELECT m.*,u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id
    WHERE m.conversation_id=$1 ORDER BY m.id DESC LIMIT 200`, [req.params.id]);
  rows.rows.reverse();
  const lastId = rows.rows.at(-1)?.id ?? membership.rows[0].last_read_message_id;
  await pool.query("UPDATE conversation_members SET last_read_message_id=$1 WHERE conversation_id=$2 AND user_id=$3", [lastId, req.params.id, req.user.id]);
  res.json({ messages: rows.rows.map((row) => ({ id: Number(row.id), text: row.text, image: row.image ?? undefined, mine: row.sender_id === req.user.id, time: timeAgo(row.created_at), sender: row.sender_name })) });
}));
app.post("/api/conversations/:id/messages", requireUser, asyncRoute(async (req, res) => {
  const membership = await pool.query("SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  if (!membership.rowCount) return fail(res, 404, "Conversation not found.");
  const messageText = text(req.body?.text, 4000);
  let image = { url: null, publicId: null };
  if (req.body?.image) image = await saveMedia(req.body.image, { folder: "titalks/messages" });
  if (!messageText && !image.url) return fail(res, 400, "Write a message or choose an image.");
  const result = await pool.query("INSERT INTO messages(conversation_id,sender_id,text,image,image_public_id) VALUES($1,$2,$3,$4,$5) RETURNING *", [req.params.id, req.user.id, messageText, image.url, image.publicId]);
  await pool.query("UPDATE conversation_members SET last_read_message_id=$1 WHERE conversation_id=$2 AND user_id=$3", [result.rows[0].id, req.params.id, req.user.id]);
  res.status(201).json({ message: { id: Number(result.rows[0].id), text: messageText, image: image.url ?? undefined, mine: true, time: "Now", sender: req.user.name } });
}));

app.use((req, res) => fail(res, 404, "Route not found."));
app.use((error, _req, res, _next) => {
  const result = safeError(error);
  if (result.status >= 500) console.error(JSON.stringify({ event: "request_failed", code: error.code ?? error.name ?? "ERROR" }));
  res.status(result.status).json({ error: result.message });
});

const latestMigration = "001_initial_schema.sql";
try {
  await pool.query("SELECT 1");
  const migration = await pool.query("SELECT 1 FROM schema_migrations WHERE name=$1", [latestMigration]).catch(() => ({ rowCount: 0 }));
  if (!migration.rowCount) throw new Error(`Database migrations are not current. Run npm run db:migrate before starting the API (missing ${latestMigration}).`);
  app.listen(port, "0.0.0.0", () => process.stdout.write(`TiTalks API listening on 0.0.0.0:${port} (PostgreSQL)\n`));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
  await pool.end();
}
