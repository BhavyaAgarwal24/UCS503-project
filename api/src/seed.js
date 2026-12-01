
import { randomBytes, scryptSync } from "node:crypto";
import { pool, withTransaction } from "./db.js";

// Allow production seeding only when explicitly authorised.
const isDevOrTest = ["development", "test"].includes(process.env.NODE_ENV);
const isAuthorizedProductionSeed =
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_PRODUCTION_DEMO_SEED === "true";

if (!isDevOrTest && !isAuthorizedProductionSeed) {
  throw new Error(
    "Seeding requires development/test mode or explicit production authorization."
  );
}

const users = [
  ["aaravmehta", "Aarav Mehta", "Computer Science", "Third year", "/images/aarav.webp"],
  ["meherkaur", "Meher Kaur", "Mechanical Engineering", "Second year", "/images/meher.webp"],
  ["devmalhotra", "Dev Malhotra", "Electronics and Computer Engineering", "Third year", "/images/dev.webp"],
  ["nainakapoor", "Naina Kapoor", "Computer Science", "Third year", "/images/naina.webp"],
  ["simrankaur", "Simran Kaur", "Biotechnology", "Third year", "/images/simran.webp"],
  ["arjunsingh", "Arjun Singh", "Civil Engineering", "Second year", "/images/arjun.webp"],
  ["faps.tiet", "FAPS TIET", "Fine Arts and Photography Society", "Society", "/images/campus.webp"],
  ["ccs.tiet", "CCS TIET", "Creative Computing Society", "Society", "/images/coding.webp"],
  ["mudra.tiet", "MUDRA TIET", "Music and Dramatic Society", "Society", "/images/event.webp"],
  ["owasp.tiet", "OWASP TIET", "Computer Science", "Society", "/images/workspace.webp"],
  ["kabirsingh", "Kabir Singh", "Computer Engineering", "Second year", "/images/kabir.webp"],
  ["riyasethi", "Riya Sethi", "Electrical Engineering", "First year", "/images/riya.webp"],
];

const password = "DevPassword123!";
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");

const ids = new Map();
const insertedPosts = [];

try {
  await withTransaction(async (client) => {
    // 1. Create demo accounts.
    for (const [username, name, branch, year, avatar] of users) {
      const id = `seed-${username.replace(/[^a-z0-9]/g, "-")}`;
      const email = `${username.replace(/[^a-z0-9]/g, ".")}@example.test`;

      await client.query(
        `INSERT INTO users
          (id, name, username, email, avatar, bio, branch, year, password_salt, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT(username) DO NOTHING`,
        [
          id,
          name,
          username,
          email,
          avatar,
          `${branch} · ${year}`,
          branch,
          year,
          salt,
          hash,
        ]
      );

      const result = await client.query(
        "SELECT id FROM users WHERE username=$1",
        [username]
      );

      if (!result.rowCount) {
        throw new Error(`Could not find seeded account: ${username}`);
      }

      ids.set(username, result.rows[0].id);

      await client.query(
        "INSERT INTO user_settings(user_id) VALUES($1) ON CONFLICT DO NOTHING",
        [result.rows[0].id]
      );
    }

    // 2. Create connections.
    for (let i = 0; i < users.length; i++) {
      const from = ids.get(users[i][0]);
      const to = ids.get(users[(i + 1) % users.length][0]);

      if (from !== to) {
        await client.query(
          `INSERT INTO connections(follower_id, followed_id)
           VALUES($1,$2) ON CONFLICT DO NOTHING`,
          [from, to]
        );
      }
    }

    // 3. Create feed posts.
    const postSeeds = [
      ["aaravmehta", "Opening a software engineering study table tonight. Bring one problem you are stuck on.", "/images/workspace.webp"],
      ["meherkaur", "A quiet afternoon at the library. Sharing my favorite study spots around campus.", "/images/library.webp"],
      ["faps.tiet", "Sketches, photographs and a full evening of creative work across campus.", "/images/campus.webp"],
      ["ccs.tiet", "Building tiny web apps at our open workshop this Friday. All years welcome.", "/images/coding.webp"],
      ["simrankaur", "MUDRA rehearsal was full of new music and good energy today.", "/images/event.webp"],
      ["arjunsingh", "Sunset practice at the sports ground. Come join the weekend game.", "/images/sports.webp"],
    ];

    for (const [username, caption, image] of postSeeds) {
      let row = await client.query(
        "SELECT id FROM posts WHERE user_id=$1 AND caption=$2",
        [ids.get(username), caption]
      );

      if (!row.rowCount) {
        row = await client.query(
          `INSERT INTO posts(user_id, caption, image, place)
           VALUES($1,$2,$3,'TIET Campus') RETURNING id`,
          [ids.get(username), caption, image]
        );
      }

      insertedPosts.push({
        id: row.rows[0].id,
        author: username,
      });
    }

    // 4. Likes, comments, bookmarks and notifications.
    for (let index = 0; index < insertedPosts.length; index++) {
      const post = insertedPosts[index];

      for (const offset of [1, 2]) {
        const actor = users[(index + offset) % users.length][0];

        if (actor !== post.author) {
          await client.query(
            `INSERT INTO post_likes(post_id, user_id)
             VALUES($1,$2) ON CONFLICT DO NOTHING`,
            [post.id, ids.get(actor)]
          );
        }
      }

      const author = ids.get(post.author);
      const commenter = ids.get(users[(index + 3) % users.length][0]);
      const commentText = "Thanks for sharing this with campus!";

      let comment = await client.query(
        "SELECT id FROM comments WHERE post_id=$1 AND user_id=$2 AND text=$3",
        [post.id, commenter, commentText]
      );

      if (!comment.rowCount) {
        comment = await client.query(
          `INSERT INTO comments(post_id,user_id,text)
           VALUES($1,$2,$3) RETURNING id`,
          [post.id, commenter, commentText]
        );
      }

      await client.query(
        `INSERT INTO bookmarks(post_id,user_id)
         VALUES($1,$2) ON CONFLICT DO NOTHING`,
        [post.id, ids.get("nainakapoor")]
      );

      if (index === 5) {
        await client.query(
          `INSERT INTO archived_posts(post_id,user_id)
           VALUES($1,$2) ON CONFLICT DO NOTHING`,
          [post.id, author]
        );
      }

      if (commenter !== post.author) {
        await client.query(
          `INSERT INTO notifications
            (recipient_id,actor_id,type,post_id,comment_id,dedupe_key)
           VALUES($1,$2,'comment',$3,$4,$5)
           ON CONFLICT DO NOTHING`,
          [
            author,
            commenter,
            post.id,
            comment.rows[0].id,
            `seed-comment:${comment.rows[0].id}`,
          ]
        );
      }
    }

    // 5. Create or refresh stories without duplicating them.
    for (let index = 0; index < 4; index++) {
      const owner = users[index][0];
      const storyUrl = users[index][4];

      const existing = await client.query(
        `SELECT id FROM stories
         WHERE user_id=$1 AND media_url=$2
         ORDER BY id DESC LIMIT 1`,
        [ids.get(owner), storyUrl]
      );

      let storyId;

      if (existing.rowCount) {
        storyId = existing.rows[0].id;

        await client.query(
          `UPDATE stories
           SET expires_at=now()+interval '24 hours'
           WHERE id=$1`,
          [storyId]
        );
      } else {
        const story = await client.query(
          `INSERT INTO stories(user_id,media_url,media_type,expires_at)
           VALUES($1,$2,'image',now()+interval '24 hours')
           RETURNING id`,
          [ids.get(owner), storyUrl]
        );

        storyId = story.rows[0].id;
      }

      await client.query(
        `INSERT INTO story_views(story_id,viewer_id)
         VALUES($1,$2) ON CONFLICT DO NOTHING`,
        [storyId, ids.get(users[(index + 1) % users.length][0])]
      );
    }

    // 6. Create reels.
    const reelSeeds = [
      [
        "devmalhotra",
        "A quick look at a student-built line follower robot.",
        "/videos/campus-reel.mp4",
        "/images/dev.webp",
      ],
      [
        "ccs.tiet",
        "Highlights from our coding club workshop.",
        "/videos/campus-reel.mp4",
        "/images/coding.webp",
      ],
    ];

    for (const [owner, caption, video, thumb] of reelSeeds) {
      const exists = await client.query(
        "SELECT id FROM reels WHERE user_id=$1 AND caption=$2",
        [ids.get(owner), caption]
      );

      let reelId;

      if (exists.rowCount) {
        reelId = exists.rows[0].id;
      } else {
        const reel = await client.query(
          `INSERT INTO reels(user_id,caption,video_url,thumbnail_url)
           VALUES($1,$2,$3,$4) RETURNING id`,
          [ids.get(owner), caption, video, thumb]
        );

        reelId = reel.rows[0].id;
      }

      const actor = ids.get("aaravmehta");

      if (actor !== ids.get(owner)) {
        await client.query(
          `INSERT INTO reel_likes(reel_id,user_id)
           VALUES($1,$2) ON CONFLICT DO NOTHING`,
          [reelId, actor]
        );
      }

      const commentText = "Nice build!";

      await client.query(
        `INSERT INTO reel_comments(reel_id,user_id,text)
         SELECT $1,$2,$3
         WHERE NOT EXISTS (
           SELECT 1 FROM reel_comments
           WHERE reel_id=$1 AND user_id=$2 AND text=$3
         )`,
        [reelId, actor, commentText]
      );
    }

    // 7. Direct conversation.
    const a = ids.get("aaravmehta");
    const b = ids.get("meherkaur");

    let conversation = await client.query(
      `SELECT c.id FROM conversations c
       WHERE c.name IS NULL
       AND EXISTS (
         SELECT 1 FROM conversation_members cm
         WHERE cm.conversation_id=c.id AND cm.user_id=$1
       )
       AND EXISTS (
         SELECT 1 FROM conversation_members cm
         WHERE cm.conversation_id=c.id AND cm.user_id=$2
       )
       AND (
         SELECT count(*) FROM conversation_members cm
         WHERE cm.conversation_id=c.id
       )=2 LIMIT 1`,
      [a, b]
    );

    if (!conversation.rowCount) {
      const created = await client.query(
        "INSERT INTO conversations(created_by) VALUES($1) RETURNING id",
        [a]
      );

      conversation = { rows: [created.rows[0]], rowCount: 1 };

      await client.query(
        `INSERT INTO conversation_members(conversation_id,user_id)
         VALUES($1,$2),($1,$3)`,
        [conversation.rows[0].id, a, b]
      );
    }

    if (
      !(await client.query(
        "SELECT 1 FROM messages WHERE conversation_id=$1",
        [conversation.rows[0].id]
      )).rowCount
    ) {
      await client.query(
        `INSERT INTO messages(conversation_id,sender_id,text)
         VALUES($1,$2,'Are you joining the study table later?'),
               ($1,$3,'Yes, see you there!')`,
        [conversation.rows[0].id, a, b]
      );
    }

    // 8. Group conversation.
    let group = await client.query(
      "SELECT id FROM conversations WHERE name='TIET project group' LIMIT 1"
    );

    if (!group.rowCount) {
      const created = await client.query(
        `INSERT INTO conversations(name,created_by)
         VALUES('TIET project group',$1) RETURNING id`,
        [a]
      );

      group = { rows: [created.rows[0]], rowCount: 1 };

      await client.query(
        `INSERT INTO conversation_members(conversation_id,user_id)
         VALUES($1,$2),($1,$3),($1,$4)`,
        [group.rows[0].id, a, b, ids.get("nainakapoor")]
      );

      await client.query(
        `INSERT INTO messages(conversation_id,sender_id,text)
         VALUES($1,$2,'I shared the latest project notes.')`,
        [group.rows[0].id, b]
      );
    }
  });

  process.stdout.write(
    `TiTalks demo seed completed successfully. ${users.length} demo accounts processed, ${insertedPosts.length} posts processed, 2 reels configured.\n`
  );

  if (isAuthorizedProductionSeed) {
    process.stdout.write(
      `Demo login: <username>@example.test / ${password}\n`
    );
  }
} finally {
  await pool.end();
}
