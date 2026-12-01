import { scryptSync } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

if (!["development", "test"].includes(process.env.NODE_ENV)) {
  throw new Error("Local seed data is restricted to development/test. Set NODE_ENV=development and run this command explicitly.");
}
if (process.env.DATABASE_URL) throw new Error("This seed command is SQLite-only. Use db:seed:postgres for an explicitly configured non-production database.");

const here = dirname(fileURLToPath(import.meta.url));
const path = resolve(process.env.TITALKS_DB_PATH ?? `${here}/../data/titalks.sqlite`);
mkdirSync(dirname(path), { recursive: true });
const db = new DatabaseSync(path);
db.exec("PRAGMA busy_timeout=5000");
db.exec("PRAGMA foreign_keys=ON");
const required = ["stories", "reels", "notifications", "reel_comments"];
if (required.some((table) => !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))) {
  db.close();
  throw new Error("Start the API once first so it can initialize the local database schema, then run the seed command.");
}

const password = "DevPassword123!";
const salt = "titalks-local-seed-v1";
const hash = scryptSync(password, salt, 64).toString("hex");
const users = [
  ["johndoe", "John Doe", "Computer Engineering", "Third year", "/pratham-ranka.webp"],
  ["aaravmehta", "Aarav Mehta", "Computer Science", "Third year", "/images/aarav.webp"],
  ["meherkaur", "Meher Kaur", "Mechanical Engineering", "Second year", "/images/meher.webp"],
  ["devmalhotra", "Dev Malhotra", "Electronics and Computer Engineering", "Third year", "/images/dev.webp"],
  ["nainakapoor", "Naina Kapoor", "Computer Science", "Third year", "/images/naina.webp"],
  ["simrankaur", "Simran Kaur", "Biotechnology", "Third year", "/images/simran.webp"],
  ["faps.tiet", "FAPS TIET", "Fine Arts and Photography Society", "Society", "/images/campus.webp"],
  ["ccs.tiet", "CCS TIET", "Creative Computing Society", "Society", "/images/coding.webp"],
  ["kabirsingh", "Kabir Singh", "Computer Engineering", "Second year", "/images/kabir.webp"],
];
const userIds = new Map();
const posts = [];
const insertUser = db.prepare(`INSERT OR IGNORE INTO users(id,name,username,email,avatar,bio,branch,year,password_salt,password_hash)
  VALUES(?,?,?,?,?,?,?,?,?,?)`);
const getUser = db.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE");
for (const [username, name, branch, year, avatar] of users) {
  const email = `${username.replace(/[^a-z0-9]/g, ".")}@thapar.edu`;
  insertUser.run(`seed-${username.replace(/[^a-z0-9]/g, "-")}`, name, username, email, avatar, `${branch} · ${year}`, branch, year, salt, hash);
  const row = getUser.get(username);
  userIds.set(username, row.id);
  db.prepare("INSERT OR IGNORE INTO user_settings(user_id) VALUES(?)").run(row.id);
}

db.exec("BEGIN IMMEDIATE");
  const connect = db.prepare("INSERT OR IGNORE INTO connections(follower_id,followed_id) VALUES(?,?)");
  for (let i=0;i<users.length;i++) connect.run(userIds.get(users[i][0]), userIds.get(users[(i+1)%users.length][0]));
  const postSeeds = [
    ["aaravmehta", "A few of us are working through graph problems at the library tonight. Bring a question if you have one.", "/images/workspace.webp"],
    ["meherkaur", "Found a quiet corner with the best light for a study break.", "/images/library.webp"],
    ["faps.tiet", "Open studio this week: bring a sketchbook, a camera, or just an idea.", "/images/campus.webp"],
    ["ccs.tiet", "We are making small tools for campus life at Friday's workshop. All years welcome.", "/images/coding.webp"],
    ["simrankaur", "Rehearsal ran late, but the last song made it worth it.", "/images/event.webp"],
    ["kabirsingh", "Saturday game at the sports ground. Message if you want a spot.", "/images/sports.webp"],
  ];
  for (const [author, caption, image] of postSeeds) {
    let row = db.prepare("SELECT id FROM posts WHERE user_id=? AND caption=?").get(userIds.get(author), caption);
    if (!row) { const created = db.prepare("INSERT INTO posts(user_id,caption,image,place) VALUES(?,?,?,'TIET Campus')").run(userIds.get(author),caption,image); row = {id:Number(created.lastInsertRowid)}; }
    posts.push({id:row.id, author});
  }
  for (let i=0;i<posts.length;i++) {
    const post=posts[i];
    for (const offset of [1,2]) { const actor=users[(i+offset)%users.length][0]; if(actor!==post.author) db.prepare("INSERT OR IGNORE INTO post_likes(post_id,user_id) VALUES(?,?)").run(post.id,userIds.get(actor)); }
    const commenter=users[(i+3)%users.length][0];
    const text=["This is a lovely idea, thanks for sharing.","I was looking for a spot like this.","Count me in for the next one."][i%3];
    let comment=db.prepare("SELECT id FROM comments WHERE post_id=? AND user_id=? AND text=?").get(post.id,userIds.get(commenter),text);
    if(!comment){const result=db.prepare("INSERT INTO comments(post_id,user_id,text) VALUES(?,?,?)").run(post.id,userIds.get(commenter),text);comment={id:Number(result.lastInsertRowid)};}
    db.prepare("INSERT OR IGNORE INTO bookmarks(post_id,user_id) VALUES(?,?)").run(post.id,userIds.get("nainakapoor"));
    if (i === posts.length - 1) db.prepare("INSERT OR IGNORE INTO archived_posts(post_id,user_id) VALUES(?,?)").run(post.id,userIds.get(post.author));
    const owner=userIds.get(post.author); if(commenter!==post.author) db.prepare("INSERT OR IGNORE INTO notifications(recipient_id,actor_id,type,post_id,comment_id,dedupe_key) VALUES(?,?,'comment',?,?,?)").run(owner,userIds.get(commenter),post.id,comment.id,`seed-comment:${comment.id}`);
  }
  db.prepare("DELETE FROM notifications WHERE dedupe_key LIKE 'seed-follow:%'").run();
  const followNotify=db.prepare("INSERT OR IGNORE INTO notifications(recipient_id,actor_id,type,dedupe_key) VALUES(?,?,'follow',?)");
  for(let i=0;i<users.length;i++){const from=users[i][0],to=users[(i+1)%users.length][0];followNotify.run(userIds.get(to),userIds.get(from),`follow:${userIds.get(from)}`);}

  for(let i=0;i<4;i++){
    const owner=users[i][0], url=users[i][4];
    let story=db.prepare("SELECT id FROM stories WHERE user_id=? AND media_url=? AND expires_at>datetime('now')").get(userIds.get(owner),url);
    if(!story){const created=db.prepare("INSERT INTO stories(user_id,media_url,media_type,expires_at) VALUES(?,?,'image',?)").run(userIds.get(owner),url,new Date(Date.now()+86400000).toISOString());story={id:Number(created.lastInsertRowid)};}
    db.prepare("INSERT OR IGNORE INTO story_views(story_id,viewer_id) VALUES(?,?)").run(story.id,userIds.get(users[(i+1)%users.length][0]));
    if(i===0)db.prepare("INSERT OR IGNORE INTO story_highlights(user_id,story_id) VALUES(?,?)").run(userIds.get(owner),story.id);
  }
  const reelSeeds=[["devmalhotra","Built a line follower in the lab; here's its first clean run.","/videos/campus-reel.mp4","/images/dev.webp"],["ccs.tiet","A few moments from the open coding workshop.","/videos/campus-reel.mp4","/images/coding.webp"]];
  for(const [owner,caption,video,thumb] of reelSeeds){
    let reel=db.prepare("SELECT id FROM reels WHERE user_id=? AND caption=?").get(userIds.get(owner),caption);
    if(!reel){const created=db.prepare("INSERT INTO reels(user_id,caption,video_url,thumbnail_url) VALUES(?,?,?,?)").run(userIds.get(owner),caption,video,thumb);reel={id:Number(created.lastInsertRowid)};}
    const actor=users[0][0];db.prepare("INSERT OR IGNORE INTO reel_likes(reel_id,user_id) VALUES(?,?)").run(reel.id,userIds.get(actor));
    const commentText="That run looks smooth!";
    let comment=db.prepare("SELECT id FROM reel_comments WHERE reel_id=? AND user_id=? AND text=?").get(reel.id,userIds.get(actor),commentText);
    if(!comment){const created=db.prepare("INSERT INTO reel_comments(reel_id,user_id,text) VALUES(?,?,?)").run(reel.id,userIds.get(actor),commentText);comment={id:Number(created.lastInsertRowid)};}
    db.prepare("INSERT OR IGNORE INTO notifications(recipient_id,actor_id,type,reel_id,dedupe_key) VALUES(?,?,'reel_comment',?,?)").run(userIds.get(owner),userIds.get(actor),reel.id,`seed-reel-comment:${comment.id}`);
  }
  const a=userIds.get("aaravmehta"), b=userIds.get("meherkaur");
  let dm=db.prepare(`SELECT c.id FROM conversations c WHERE c.name IS NULL AND EXISTS(SELECT 1 FROM conversation_members x WHERE x.conversation_id=c.id AND x.user_id=?) AND EXISTS(SELECT 1 FROM conversation_members x WHERE x.conversation_id=c.id AND x.user_id=?) AND (SELECT count(*) FROM conversation_members x WHERE x.conversation_id=c.id)=2 LIMIT 1`).get(a,b);
  if(!dm){const c=db.prepare("INSERT INTO conversations(created_by) VALUES(?)").run(a);dm={id:Number(c.lastInsertRowid)};db.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)").run(dm.id,a,dm.id,b);}
  if(!db.prepare("SELECT 1 FROM messages WHERE conversation_id=?").get(dm.id))db.prepare("INSERT INTO messages(conversation_id,sender_id,text,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP),(?,?,?,CURRENT_TIMESTAMP)").run(dm.id,a,"Are you coming to the study table later?",dm.id,b,"Yes, I will be there after class.");
  let group=db.prepare("SELECT id FROM conversations WHERE name='TIET project group' LIMIT 1").get();
  if(!group){const result=db.prepare("INSERT INTO conversations(name,created_by) VALUES('TIET project group',?)").run(a);group={id:Number(result.lastInsertRowid)};db.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?),(?,?)").run(group.id,a,group.id,b,group.id,userIds.get("nainakapoor"));db.prepare("INSERT INTO messages(conversation_id,sender_id,text,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP)").run(group.id,b,"I shared the workshop notes in the group.");}
db.exec("COMMIT");
process.stdout.write("Local development data is ready. Seed accounts use the same password: " + password + String.fromCharCode(10));
db.close();
