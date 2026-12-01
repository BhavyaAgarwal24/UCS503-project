import express from "express";
import { DatabaseSync } from "node:sqlite";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be configured in production. SQLite is only available for local development.");
} else if (process.env.DATABASE_URL) {
  await import("./server.pg.js");
} else {

const here = dirname(fileURLToPath(import.meta.url));
const databasePath = resolve(process.env.TITALKS_DB_PATH ?? `${here}/../data/titalks.sqlite`);
mkdirSync(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE, avatar TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '',
    branch TEXT NOT NULL DEFAULT 'Computer Science', year TEXT NOT NULL DEFAULT 'First year',
    followers INTEGER NOT NULL DEFAULT 0, following INTEGER NOT NULL DEFAULT 0,
    password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS google_registrations (
    token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    caption TEXT NOT NULL, image TEXT NOT NULL, place TEXT NOT NULL DEFAULT 'TIET Campus', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS connections (
    follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    followed_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, followed_id), CHECK (follower_id <> followed_id)
  );
  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS conversation_members (
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_message_id INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (conversation_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL DEFAULT '', image TEXT, created_at TEXT NOT NULL
  );
`);

const defaultSalt = "titalks-demo-account";
const demoPasswordHash = scryptSync("demo123", defaultSalt, 64).toString("hex");
const demo = db.prepare("SELECT id FROM users WHERE id = ?").get("user-john");
if (!demo) {
  db.prepare(`INSERT INTO users (id,name,username,email,avatar,bio,branch,year,followers,following,password_salt,password_hash)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    "user-john", "John Doe", "johndoe", "john.doe@thapar.edu", "/pratham-ranka.webp",
    "Computer Engineering · campus builder", "Computer Engineering", "Third year", 1248, 486,
    defaultSalt, demoPasswordHash,
  );
}
// Keep API-created post IDs separate from the static prototype feed IDs.
const latestPost = db.prepare("SELECT MAX(id) AS id FROM posts").get();
if (!latestPost?.id) {
  const sequence = db.prepare("UPDATE sqlite_sequence SET seq = 1000 WHERE name = 'posts'").run();
  if (!sequence.changes) db.prepare("INSERT INTO sqlite_sequence(name,seq) VALUES ('posts',1000)").run();
}

const app = express();
app.disable("x-powered-by");
const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:5173").replace(/\/$/, "");
const allowedOrigins = new Set([webOrigin, ...(process.env.CORS_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean)]);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(cors({ origin(origin, callback) {
  if (!origin || allowedOrigins.has(origin) || (process.env.NODE_ENV !== "production" && ["http://localhost:5173", "http://127.0.0.1:5173"].includes(origin))) return callback(null, true);
  return callback(new Error("Origin is not allowed."));
}, credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use((req, res, next) => {
  if (["POST", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    if (origin && !allowedOrigins.has(origin) && !(process.env.NODE_ENV !== "production" && ["http://localhost:5173", "http://127.0.0.1:5173"].includes(origin))) return res.status(403).json({ error: "Request origin is not allowed." });
  }
  next();
});
const cookieName = "titalks_session";
const googleStateCookie = "titalks_google_state";
const googleRegistrationCookie = "titalks_google_registration";
const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3001/api/auth/google/callback";
const secureCookie = process.env.NODE_ENV === "production";
const cookieValue = (header, name) => header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
const tokenDigest = (token) => createHash("sha256").update(token).digest("hex");
const sameSecret = (left, right) => typeof left === "string" && typeof right === "string" && left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));
const redirectToWeb = (res, key, value) => {
  const target = new URL("/", webOrigin);
  target.searchParams.set(key, value);
  res.redirect(target.toString());
};
const connectionCounts = db.prepare(`SELECT
  (SELECT COUNT(*) FROM connections WHERE followed_id = ?) AS followers,
  (SELECT COUNT(*) FROM connections WHERE follower_id = ?) AS following`);
const toUser = (row) => {
  const counts = connectionCounts.get(row.id, row.id);
  return {
    id: row.id, name: row.name, username: row.username, email: row.email, avatar: row.avatar,
    bio: row.bio, branch: row.branch, year: row.year,
    followers: counts.followers, following: counts.following,
  };
};
const issueSession = (res, userId) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").run(tokenDigest(token), userId, expiresAt);
  res.cookie(cookieName, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 24 * 60 * 60 * 1000 });
};
app.use((req, _res, next) => {
  const token = cookieValue(req.headers.cookie, cookieName);
  if (token) {
    const session = db.prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?").get(tokenDigest(token), Date.now());
    if (session) req.user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id);
  }
  next();
});
const requireUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: "Sign in to continue." });
const error = (res, status, message) => res.status(status).json({ error: message });
const userSelect = db.prepare("SELECT * FROM users WHERE email = ?");
const verifyPassword = (row, password) => {
  if (typeof password !== "string" || !row) return false;
  const candidate = scryptSync(password, row.password_salt, 64);
  const expected = Buffer.from(row.password_hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
};

app.get("/api/health", (_req, res) => res.json({ ok: true, database: "sqlite" }));
app.get("/api/auth/session", (req, res) => res.json({ user: req.user ? toUser(req.user) : null }));
app.post("/api/auth/login", (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const user = userSelect.get(email);
  if (!verifyPassword(user, req.body?.password)) return error(res, 401, "Email or password is incorrect.");
  issueSession(res, user.id);
  res.json({ user: toUser(user) });
});
app.get("/api/auth/google/register", (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) return redirectToWeb(res, "authError", "google_not_configured");
  const state = randomBytes(32).toString("base64url");
  res.cookie(googleStateCookie, state, { httpOnly: true, sameSite: "lax", secure: secureCookie, path: "/", maxAge: 10 * 60 * 1000 });
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleRedirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    hd: "thapar.edu",
    prompt: "select_account",
  }).toString();
  res.redirect(target.toString());
});
app.get("/api/auth/google/callback", async (req, res) => {
  const state = cookieValue(req.headers.cookie, googleStateCookie);
  res.clearCookie(googleStateCookie, { httpOnly: true, sameSite: "lax", secure: secureCookie, path: "/" });
  if (req.query.error || !sameSecret(req.query.state, state) || typeof req.query.code !== "string") return redirectToWeb(res, "authError", "google_failed");
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: req.query.code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) throw new Error("Token exchange failed");
    const tokens = await tokenResponse.json();
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileResponse.ok) throw new Error("Google profile lookup failed");
    const googleProfile = await profileResponse.json();
    const email = typeof googleProfile.email === "string" ? googleProfile.email.trim().toLowerCase() : "";
    if (googleProfile.email_verified !== true || !/^[^\s@]+@thapar\.edu$/.test(email)) return redirectToWeb(res, "authError", "google_domain");
    if (userSelect.get(email)) return redirectToWeb(res, "authError", "account_exists");
    const registrationToken = randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO google_registrations (token_hash,email,name,expires_at) VALUES (?,?,?,?)").run(
      tokenDigest(registrationToken), email, typeof googleProfile.name === "string" ? googleProfile.name : email.split("@")[0], Date.now() + 10 * 60 * 1000,
    );
    res.cookie(googleRegistrationCookie, registrationToken, { httpOnly: true, sameSite: "lax", secure: secureCookie, path: "/", maxAge: 10 * 60 * 1000 });
    return res.redirect(`${webOrigin}/?google_registration=complete`);
  } catch (cause) {
    console.error("Google registration failed:", cause instanceof Error ? cause.message : cause);
    return redirectToWeb(res, "authError", "google_failed");
  }
});
app.get("/api/auth/google/registration", (req, res) => {
  const token = cookieValue(req.headers.cookie, googleRegistrationCookie);
  const pending = token && db.prepare("SELECT email,name FROM google_registrations WHERE token_hash = ? AND expires_at > ?").get(tokenDigest(token), Date.now());
  if (!pending) return error(res, 401, "Google verification expired. Start Google sign-up again.");
  res.json({ email: pending.email, name: pending.name });
});
app.post("/api/auth/google/complete", (req, res) => {
  const token = cookieValue(req.headers.cookie, googleRegistrationCookie);
  const pending = token && db.prepare("SELECT token_hash,email,name FROM google_registrations WHERE token_hash = ? AND expires_at > ?").get(tokenDigest(token), Date.now());
  if (!pending) return error(res, 401, "Google verification expired. Start Google sign-up again.");
  const username = typeof req.body?.username === "string" ? req.body.username.trim().replace(/^@/, "").toLowerCase() : "";
  const password = req.body?.password;
  if (username.length < 3 || !/^[a-z0-9._]+$/.test(username)) return error(res, 400, "Choose a valid username with at least 3 letters, numbers, dots, or underscores.");
  if (typeof password !== "string" || password.length < 6) return error(res, 400, "Password must contain at least 6 characters.");
  if (userSelect.get(pending.email)) return error(res, 409, "An account already exists for that email. Sign in with your password.");
  if (db.prepare("SELECT id FROM users WHERE username = ?").get(username)) return error(res, 409, "That username is already taken.");
  const id = `user-${randomBytes(12).toString("hex")}`;
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  const branch = typeof req.body?.branch === "string" ? req.body.branch : "Computer Science";
  const year = typeof req.body?.year === "string" ? req.body.year : "First year";
  const user = { id, name: pending.name, username, email: pending.email, avatar: "/avatar-blank.svg", bio: `${branch} · ${year}`, branch, year, followers: 0, following: 0 };
  db.prepare(`INSERT INTO users (id,name,username,email,avatar,bio,branch,year,password_salt,password_hash)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(user.id,user.name,user.username,user.email,user.avatar,user.bio,user.branch,user.year,salt,hash);
  db.prepare("DELETE FROM google_registrations WHERE token_hash = ?").run(pending.token_hash);
  res.clearCookie(googleRegistrationCookie, { httpOnly: true, sameSite: "lax", secure: secureCookie, path: "/" });
  issueSession(res, id);
  res.status(201).json({ user });
});
app.post("/api/auth/register", (req, res) => {
  const { name, username, email, password, branch, year } = req.body ?? {};
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanUsername = typeof username === "string" ? username.trim().replace(/^@/, "").toLowerCase() : "";
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (cleanName.length < 2 || cleanUsername.length < 3 || !/^[a-z0-9._]+$/.test(cleanUsername)) return error(res, 400, "Enter a valid name and username (at least 3 letters, numbers, dots, or underscores).");
  if (!/^[^\s@]+@thapar\.edu$/.test(cleanEmail)) return error(res, 400, "Use an email address ending in @thapar.edu.");
  if (typeof password !== "string" || password.length < 6) return error(res, 400, "Password must contain at least 6 characters.");
  if (userSelect.get(cleanEmail)) return error(res, 409, "An account with this email already exists.");
  if (db.prepare("SELECT id FROM users WHERE username = ?").get(cleanUsername)) return error(res, 409, "That username is already taken.");
  const id = `user-${randomBytes(12).toString("hex")}`;
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  const user = { id, name: cleanName, username: cleanUsername, email: cleanEmail, avatar: "/avatar-blank.svg", bio: `${branch ?? "Computer Science"} · ${year ?? "First year"}`, branch: branch ?? "Computer Science", year: year ?? "First year", followers: 0, following: 0 };
  try {
    db.prepare(`INSERT INTO users (id,name,username,email,avatar,bio,branch,year,password_salt,password_hash)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(user.id,user.name,user.username,user.email,user.avatar,user.bio,user.branch,user.year,salt,hash);
  } catch { return error(res, 409, "That email or username is already registered."); }
  issueSession(res, id);
  res.status(201).json({ user });
});
app.post("/api/auth/logout", (req, res) => {
  const token = cookieValue(req.headers.cookie, cookieName);
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenDigest(token));
  res.clearCookie(cookieName, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  res.json({ ok: true });
});

app.get("/api/users/:username", (req, res) => {
  const row = db.prepare(`SELECT id,name,username,avatar,bio,branch,year
    FROM users WHERE username = ? COLLATE NOCASE`).get(req.params.username);
  if (!row) return error(res, 404, "That profile could not be found.");
  const counts = connectionCounts.get(row.id, row.id);
  res.json({ user: { ...row, email: "", ...counts } });
});

app.patch("/api/profile", requireUser, (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const username = typeof req.body?.username === "string" ? req.body.username.trim().replace(/^@/, "").toLowerCase() : "";
  const bio = typeof req.body?.bio === "string" ? req.body.bio.trim() : "";
  const avatar = typeof req.body?.avatar === "string" ? req.body.avatar : "";
  if (name.length < 2 || name.length > 80) return error(res, 400, "Name must be between 2 and 80 characters.");
  if (!/^[a-z0-9._]{3,30}$/.test(username)) return error(res, 400, "Username must be 3 to 30 letters, numbers, dots, or underscores.");
  if (bio.length > 150) return error(res, 400, "Bio must be 150 characters or fewer.");
  if (avatar.length > 6_000_000 || !(/^(\/|https:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(avatar))) {
    return error(res, 400, "Choose an image smaller than 4 MB.");
  }
  const duplicate = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id <> ?").get(username, req.user.id);
  if (duplicate) return error(res, 409, "That username is already taken.");
  db.prepare("UPDATE users SET name = ?, username = ?, bio = ?, avatar = ? WHERE id = ?")
    .run(name, username, bio, avatar, req.user.id);
  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: toUser(updated) });
});

app.get("/api/users", requireUser, (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const rows = search
    ? db.prepare(`SELECT id,name,username,avatar,bio,branch,year FROM users
        WHERE id <> ? AND (name LIKE ? OR username LIKE ? OR branch LIKE ?)
        ORDER BY name COLLATE NOCASE LIMIT 100`).all(req.user.id, `%${search}%`, `%${search}%`, `%${search}%`)
    : db.prepare(`SELECT id,name,username,avatar,bio,branch,year FROM users
        WHERE id <> ? ORDER BY name COLLATE NOCASE LIMIT 100`).all(req.user.id);
  res.json({ users: rows.map((row) => ({ ...row, email: "", ...connectionCounts.get(row.id, row.id) })) });
});

app.get("/api/connections", requireUser, (req, res) => {
  const rows = db.prepare(`SELECT u.username FROM connections c JOIN users u ON u.id = c.followed_id
    WHERE c.follower_id = ? ORDER BY u.username COLLATE NOCASE`).all(req.user.id);
  res.json({ usernames: rows.map((row) => row.username) });
});

app.get("/api/users/:username/connections", requireUser, (req, res) => {
  const target = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(req.params.username);
  if (!target) return error(res, 404, "That profile could not be found.");
  const type = req.query.type === "followers" ? "followers" : "following";
  const sql = type === "followers"
    ? `SELECT u.id,u.name,u.username,u.avatar,u.bio,u.branch,u.year FROM connections c JOIN users u ON u.id=c.follower_id WHERE c.followed_id = ? ORDER BY u.username COLLATE NOCASE`
    : `SELECT u.id,u.name,u.username,u.avatar,u.bio,u.branch,u.year FROM connections c JOIN users u ON u.id=c.followed_id WHERE c.follower_id = ? ORDER BY u.username COLLATE NOCASE`;
  const users = db.prepare(sql).all(target.id).map((row) => ({ ...row, email: "", ...connectionCounts.get(row.id, row.id) }));
  res.json({ users });
});

app.post("/api/users/:username/connect", requireUser, (req, res) => {
  const target = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(req.params.username);
  if (!target) return error(res, 404, "That account is not available to connect.");
  if (target.id === req.user.id) return error(res, 400, "You cannot connect to your own account.");
  const existing = db.prepare("SELECT 1 FROM connections WHERE follower_id = ? AND followed_id = ?").get(req.user.id, target.id);
  let connected;
  if (existing) {
    db.prepare("DELETE FROM connections WHERE follower_id = ? AND followed_id = ?").run(req.user.id, target.id);
    connected = false;
  } else {
    db.prepare("INSERT INTO connections (follower_id,followed_id) VALUES (?,?)").run(req.user.id, target.id);
    connected = true;
  }
  const currentUser = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  const updatedTarget = db.prepare("SELECT * FROM users WHERE id = ?").get(target.id);
  res.json({ connected, user: toUser(currentUser), target: toUser(updatedTarget) });
});

const messageTime = (timestamp) => {
  const date = new Date(timestamp);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 1) return "Now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const membersForConversation = db.prepare(`SELECT u.id,u.name,u.username,u.avatar,u.bio,u.branch,u.year
  FROM conversation_members cm JOIN users u ON u.id = cm.user_id
  WHERE cm.conversation_id = ? ORDER BY u.name COLLATE NOCASE`);
const latestMessageForConversation = db.prepare(`SELECT text,image,created_at FROM messages
  WHERE conversation_id = ? ORDER BY id DESC LIMIT 1`);
const buildConversation = (row, currentUserId) => {
  const members = membersForConversation.all(row.id);
  const others = members.filter((member) => member.id !== currentUserId);
  const group = members.length > 2;
  const peer = others[0];
  const last = latestMessageForConversation.get(row.id);
  const unread = db.prepare(`SELECT COUNT(*) AS count FROM messages m
    JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
    WHERE cm.conversation_id = ? AND cm.user_id = ? AND m.sender_id <> cm.user_id AND m.id > cm.last_read_message_id`).get(row.id, currentUserId).count;
  return {
    id: row.id,
    name: group ? row.name : peer?.name ?? "Conversation",
    username: group ? "group" : peer?.username ?? "unknown",
    avatar: group ? "/images/team.webp" : peer?.avatar ?? "/avatar-blank.svg",
    lastMessage: last ? (last.image ? "Photo" : last.text) : "Start a conversation",
    time: last ? messageTime(last.created_at) : "now",
    unread: unread > 0,
    group,
    messages: [],
  };
};
app.get("/api/conversations", requireUser, (req, res) => {
  const rows = db.prepare(`SELECT c.* FROM conversations c
    JOIN conversation_members cm ON cm.conversation_id = c.id
    WHERE cm.user_id = ?
    ORDER BY COALESCE((SELECT MAX(m.id) FROM messages m WHERE m.conversation_id = c.id), c.id) DESC`).all(req.user.id);
  res.json({ conversations: rows.map((row) => buildConversation(row, req.user.id)) });
});
app.post("/api/conversations", requireUser, (req, res) => {
  const usernames = Array.isArray(req.body?.usernames)
    ? [...new Set(req.body.usernames.filter((value) => typeof value === "string").map((value) => value.trim().replace(/^@/, "").toLowerCase()))]
    : [];
  if (!usernames.length || usernames.length > 19) return error(res, 400, "Choose between 1 and 19 people to start a conversation.");
  const recipients = usernames.map((username) => db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(username));
  if (recipients.some((recipient) => !recipient)) return error(res, 404, "One or more accounts could not be found.");
  if (recipients.some((recipient) => recipient.id === req.user.id)) return error(res, 400, "You cannot start a conversation with yourself.");
  const participantIds = [...new Set([req.user.id, ...recipients.map((recipient) => recipient.id)])].sort();
  const isGroup = participantIds.length > 2;
  if (!isGroup) {
    const candidates = db.prepare(`SELECT c.id FROM conversations c
      JOIN conversation_members cm ON cm.conversation_id = c.id
      WHERE cm.user_id = ? AND c.name IS NULL`).all(req.user.id);
    for (const candidate of candidates) {
      const existingIds = membersForConversation.all(candidate.id).map((member) => member.id).sort();
      if (existingIds.length === participantIds.length && existingIds.every((id, index) => id === participantIds[index])) {
        const row = db.prepare("SELECT * FROM conversations WHERE id = ?").get(candidate.id);
        return res.json({ conversation: buildConversation(row, req.user.id) });
      }
    }
  }
  const name = isGroup && typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 80) || "TIET group" : null;
  db.exec("BEGIN IMMEDIATE");
  try {
    const created = db.prepare("INSERT INTO conversations (name,created_by) VALUES (?,?)").run(name, req.user.id);
    const conversationId = Number(created.lastInsertRowid);
    const insertMember = db.prepare("INSERT INTO conversation_members (conversation_id,user_id) VALUES (?,?)");
    for (const id of participantIds) insertMember.run(conversationId, id);
    db.exec("COMMIT");
    const row = db.prepare("SELECT * FROM conversations WHERE id = ?").get(conversationId);
    return res.status(201).json({ conversation: buildConversation(row, req.user.id) });
  } catch (cause) {
    db.exec("ROLLBACK");
    throw cause;
  }
});
app.get("/api/conversations/:id/messages", requireUser, (req, res) => {
  const conversationId = Number(req.params.id);
  const membership = db.prepare("SELECT last_read_message_id FROM conversation_members WHERE conversation_id = ? AND user_id = ?").get(conversationId, req.user.id);
  if (!membership) return error(res, 404, "Conversation not found.");
  const rows = db.prepare(`SELECT m.*,u.name AS sender_name FROM messages m JOIN users u ON u.id=m.sender_id
    WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT 200`).all(conversationId).reverse();
  const lastId = rows.at(-1)?.id ?? membership.last_read_message_id;
  db.prepare("UPDATE conversation_members SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?").run(lastId, conversationId, req.user.id);
  res.json({ messages: rows.map((row) => ({ id: row.id, text: row.text, image: row.image ?? undefined, mine: row.sender_id === req.user.id, time: messageTime(row.created_at), sender: row.sender_name })) });
});
app.post("/api/conversations/:id/messages", requireUser, (req, res) => {
  const conversationId = Number(req.params.id);
  const membership = db.prepare("SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?").get(conversationId, req.user.id);
  if (!membership) return error(res, 404, "Conversation not found.");
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const image = typeof req.body?.image === "string" ? req.body.image : null;
  if (!text && !image) return error(res, 400, "Write a message or choose an image.");
  if (image && (image.length > 6_000_000 || !/^data:image\/(png|jpe?g|webp|gif);base64,/.test(image))) return error(res, 400, "Choose an image smaller than 4 MB.");
  const createdAt = new Date().toISOString();
  const inserted = db.prepare("INSERT INTO messages (conversation_id,sender_id,text,image,created_at) VALUES (?,?,?,?,?)").run(conversationId, req.user.id, text, image, createdAt);
  const message = { id: Number(inserted.lastInsertRowid), text, image: image ?? undefined, mine: true, time: messageTime(createdAt), sender: req.user.name };
  db.prepare("UPDATE conversation_members SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?").run(message.id, conversationId, req.user.id);
  return res.status(201).json({ message });
});

const postSelect = `SELECT p.*, u.name AS author, u.username AS handle, u.avatar, u.branch, u.year
  FROM posts p JOIN users u ON u.id = p.user_id`;
const toPost = (row) => ({ id: row.id, author: row.author, handle: row.handle, avatar: row.avatar, image: row.image, place: row.place,
  time: "Just now", caption: row.caption, likes: 0, comments: 0, tags: [...new Set((row.caption.match(/#[\w]+/g) ?? []))],
  authorType: "student", context: `${row.branch} · ${row.year}` });
app.get("/api/posts/feed", (_req, res) => {
  const rows = db.prepare(`${postSelect} ORDER BY p.id DESC LIMIT 50`).all();
  res.json({ posts: rows.map(toPost) });
});
app.post("/api/posts", requireUser, (req, res) => {
  const caption = typeof req.body?.caption === "string" ? req.body.caption.trim() : "";
  const image = typeof req.body?.image === "string" ? req.body.image : "";
  if (!caption) return error(res, 400, "A post caption is required.");
  if (!image || image.length > 6_000_000) return error(res, 400, "Choose an image smaller than 4 MB.");
  if (!/^https?:\/\//.test(image) && !/^data:image\/(png|jpe?g|webp|gif);base64,/.test(image)) return error(res, 400, "Posts must use an image URL or supported image upload.");
  const result = db.prepare("INSERT INTO posts (user_id,caption,image) VALUES (?,?,?)").run(req.user.id, caption, image);
  const row = db.prepare(`${postSelect} WHERE p.id = ?`).get(Number(result.lastInsertRowid));
  res.status(201).json({ post: toPost(row) });
});
app.patch("/api/posts/:id", requireUser, (req, res) => {
  const caption = typeof req.body?.caption === "string" ? req.body.caption.trim() : "";
  if (!caption) return error(res, 400, "A post caption is required.");
  const result = db.prepare("UPDATE posts SET caption = ? WHERE id = ? AND user_id = ?").run(caption, Number(req.params.id), req.user.id);
  if (!result.changes) return error(res, 404, "Post not found or you do not own it.");
  const row = db.prepare(`${postSelect} WHERE p.id = ?`).get(Number(req.params.id));
  res.json({ post: toPost(row) });
});
app.delete("/api/posts/:id", requireUser, (req, res) => {
  const result = db.prepare("DELETE FROM posts WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.user.id);
  if (!result.changes) return error(res, 404, "Post not found or you do not own it.");
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  console.error(JSON.stringify({ event: "request_failed", code: err?.code ?? err?.type ?? "ERROR" }));
  res.status(err?.status === 413 ? 413 : 400).json({ error: err?.status === 413 ? "The request is too large." : "The request could not be processed." });
});
const port = Number(process.env.PORT ?? 3001);
app.listen(port, "0.0.0.0", () => console.log(`TiTalks API listening at http://0.0.0.0:${port} (SQLite development mode)`));
}
