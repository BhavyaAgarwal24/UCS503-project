import assert from "node:assert/strict";

const origin = process.env.TITALKS_API_URL ?? "http://127.0.0.1:3001";
const password = "DevPassword123!";
async function login(username, userPassword = password) {
  const response = await fetch(`${origin}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: `${username}@thapar.edu`, password: userPassword }) });
  assert.equal(response.status, 200, `login for ${username}`);
  const cookie = response.headers.getSetCookie?.().find((value) => value.startsWith("titalks_session="))?.split(";", 1)[0];
  assert.ok(cookie, `session cookie for ${username}`);
  return cookie;
}
async function request(path, cookie, method = "GET", body) {
  const response = await fetch(`${origin}${path}`, { method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await response.text();
  let data = {}; try { data = text ? JSON.parse(text) : {}; } catch { throw new Error(`${method} ${path} returned invalid JSON: ${text.slice(0,100)}`); }
  return { response, data };
}

const aarav = await login("aaravmehta");
const meher = await login("meherkaur");
const dev = await login("devmalhotra");

const profileBefore = (await request("/api/users/aaravmehta", meher)).data.user;
const profileUpdate = await request("/api/profile", aarav, "PATCH", { ...profileBefore, avatar: "/images/ananya.webp" });
assert.equal(profileUpdate.response.status, 200, "profile edit persists");
assert.equal((await request("/api/users/aaravmehta", meher)).data.user.avatar, "/images/ananya.webp", "other accounts see updated profile photos");
assert.equal((await request("/api/profile", aarav, "PATCH", { ...profileBefore, avatar: profileBefore.avatar })).response.status, 200, "test restores the seed profile");

const disconnect = await request("/api/users/meherkaur/connect", aarav, "POST", {});
assert.equal(disconnect.data.connected, false, "seed connection can be removed");
assert.equal((await request("/api/users/aaravmehta/connections?type=following", aarav)).data.users.some((item) => item.username === "meherkaur"), false);
const reconnect = await request("/api/users/meherkaur/connect", aarav, "POST", {});
assert.equal(reconnect.data.connected, true, "connection can be restored");
assert.ok((await request("/api/notifications", meher)).data.notifications.some((item) => item.type === "follow" && item.username === "aaravmehta"), "following creates recipient activity");

const unauth = await request("/api/notifications", null);
assert.equal(unauth.response.status, 401, "notifications require a session");
const directRegistration = await request("/api/auth/register", null, "POST", { name: "Unauthorized Student", username: `unauthorized${Date.now()}`, email: "unauthorized@thapar.edu", password: "secure123" });
assert.equal(directRegistration.response.status, 403, "account creation requires completed Google verification");
const reels = await request("/api/reels?limit=20", meher);
assert.equal(reels.response.status, 200);
assert.ok(reels.data.reels.length >= 1, "seeded reels load");
const reel = reels.data.reels.find((item) => item.creator === "devmalhotra");
assert.ok(reel, "seeded reel for target account exists");
const initialComments = await request(`/api/reels/${reel.id}/comments`, meher);
assert.ok(initialComments.data.comments.length >= 1, "seeded reel comments load");
const reelLike = await request(`/api/reels/${reel.id}/like`, meher, "POST", {});
assert.equal(reelLike.data.liked, true);
assert.equal((await request(`/api/reels/${reel.id}/like`, meher, "POST", {})).data.likes, reelLike.data.likes, "duplicate reel likes stay idempotent");
assert.ok((await request("/api/notifications", dev)).data.notifications.some((item) => item.type === "reel_like" && item.username === "meherkaur" && item.reelId === reel.id));
assert.equal((await request(`/api/reels/${reel.id}/like`, meher, "DELETE")).data.liked, false);
assert.equal((await request(`/api/reels/${reel.id}/bookmark`, meher, "POST", {})).response.status, 200);
assert.equal((await request(`/api/reels/${reel.id}/bookmark`, meher, "DELETE")).response.status, 200);
const reelCommentText = `local smoke reel comment ${Date.now()}`;
const newReelComment = await request(`/api/reels/${reel.id}/comments`, meher, "POST", { text: reelCommentText });
assert.equal(newReelComment.response.status, 201);
assert.equal(newReelComment.data.comment.author.username, "meherkaur");
const refreshedReelComments = await request(`/api/reels/${reel.id}/comments`, meher);
assert.ok(refreshedReelComments.data.comments.some((comment) => comment.text === reelCommentText), "reel comment persists after reload");
const devActivity = await request("/api/notifications", dev);
const reelNotice = devActivity.data.notifications.find((item) => item.type === "reel_comment" && item.username === "meherkaur" && item.reelId === reel.id);
assert.ok(reelNotice && !reelNotice.read, "reel comment creates unread notification for its owner");
assert.equal((await request(`/api/notifications/${reelNotice.id}/read`, dev, "PATCH", {})).response.status, 200);
assert.equal((await request("/api/notifications", dev)).data.notifications.find((item) => item.id === reelNotice.id).read, true, "read state persists");
assert.equal((await request(`/api/notifications/${reelNotice.id}`, meher, "DELETE")).response.status, 404, "another user's notification cannot be deleted");

const createdPost = await request("/api/posts", aarav, "POST", { caption: `local smoke post ${Date.now()}`, image: "data:image/png;base64,AA" });
assert.equal(createdPost.response.status, 201);
const postId = createdPost.data.post.id;
assert.equal((await request(`/api/posts/${postId}/like`, meher, "POST", {})).data.likes, 1);
assert.equal((await request(`/api/posts/${postId}/like`, meher, "POST", {})).data.likes, 1, "duplicate likes stay idempotent");
const postNotice = (await request("/api/notifications", aarav)).data.notifications.find((item) => item.type === "like" && item.postId === postId);
assert.ok(postNotice && postNotice.username === "meherkaur");
const createdComment = await request(`/api/posts/${postId}/comments`, meher, "POST", { text: "A persisted first comment" });
assert.equal(createdComment.response.status, 201);
const reply = await request(`/api/posts/${postId}/comments`, aarav, "POST", { text: "A persisted reply", parentId: createdComment.data.comment.id });
assert.equal(reply.response.status, 201);
assert.ok((await request(`/api/posts/${postId}/comments`, aarav)).data.comments.some((item) => item.text === "A persisted reply"));
assert.ok((await request("/api/notifications", meher)).data.notifications.some((item) => item.type === "reply" && item.postId === postId));
assert.equal((await request(`/api/posts/${postId}/bookmark`, meher, "POST", {})).response.status, 200);
assert.ok((await request("/api/posts/saved", meher)).data.posts.some((item) => item.id === postId));
assert.equal((await request(`/api/posts/${postId}/archive`, meher, "POST", {})).response.status, 403, "only the post owner can archive");
assert.equal((await request(`/api/posts/${postId}`, meher, "DELETE")).response.status, 404, "another user cannot delete a post");
assert.equal((await request(`/api/posts/${postId}`, aarav, "DELETE")).response.status, 200);

const createdReel = await request("/api/reels", aarav, "POST", { video: "data:video/mp4;base64,AA", caption: "Disposable local smoke reel" });
assert.equal(createdReel.response.status, 201);
const reelId = createdReel.data.reel.id;
assert.equal((await request(`/api/reels/${reelId}`, meher, "PATCH", { caption: "Not the owner" })).response.status, 404);
assert.equal((await request(`/api/reels/${reelId}`, aarav, "PATCH", { caption: "Updated smoke reel" })).response.status, 200);
assert.equal((await request(`/api/reels/${reelId}`, aarav, "DELETE")).response.status, 200);

const stories = await request("/api/stories/feed", aarav);
assert.ok(stories.data.stories.length >= 1, "active story feed loads");
const story = stories.data.stories.find((item) => item.username === "meherkaur");
if (story) assert.equal((await request(`/api/stories/${story.id}/view`, aarav, "POST", {})).response.status, 200);
const ownStory = stories.data.stories.find((item) => item.username === "aaravmehta");
if (ownStory) {
  assert.equal((await request(`/api/stories/${ownStory.id}/highlight`, aarav, "POST", {})).response.status, 200);
  assert.ok((await request("/api/stories/highlights", aarav)).data.stories.some((item) => item.id === ownStory.id));
}
const conversations = await request("/api/conversations", aarav);
assert.ok(conversations.data.conversations.length >= 1, "seeded direct and group conversations load");
const direct = conversations.data.conversations.find((item) => item.username === "meherkaur");
assert.ok(direct, "seeded direct conversation is available to both members");
const newMessageText = `local smoke message ${Date.now()}`;
assert.equal((await request(`/api/conversations/${direct.id}/messages`, aarav, "POST", { text: newMessageText })).response.status, 201);
const meherInbox = await request("/api/conversations", meher);
const sharedDirect = meherInbox.data.conversations.find((item) => item.id === direct.id);
assert.ok(sharedDirect, "direct conversation is visible to the second account");
const sharedMessages = await request(`/api/conversations/${direct.id}/messages`, meher);
assert.ok(sharedMessages.data.messages.some((item) => item.text === newMessageText), "message persists across user accounts");

const resetRequest = await request("/api/auth/password-reset/request", null, "POST", { email: "meherkaur@thapar.edu" });
assert.equal(resetRequest.response.status, 200);
assert.ok(resetRequest.data.resetUrl, "local development returns a usable reset link");
const resetToken = new URL(resetRequest.data.resetUrl).searchParams.get("token");
assert.ok(resetToken);
const temporaryPassword = `temporary-${Date.now()}`;
let temporaryPasswordApplied = false;
try {
  const changed = await request("/api/auth/password-reset/complete", null, "POST", { token: resetToken, password: temporaryPassword });
  temporaryPasswordApplied = changed.response.ok;
  assert.equal(changed.response.status, 200);
  assert.equal((await request("/api/auth/password-reset/complete", null, "POST", { token: resetToken, password: temporaryPassword })).response.status, 400, "reset links are single use");
  assert.ok(await login("meherkaur", temporaryPassword), "password reset changes the account password");
} finally {
  if (temporaryPasswordApplied) {
    const restoreRequest = await request("/api/auth/password-reset/request", null, "POST", { email: "meherkaur@thapar.edu" });
    const restoreToken = new URL(restoreRequest.data.resetUrl).searchParams.get("token");
    assert.equal((await request("/api/auth/password-reset/complete", null, "POST", { token: restoreToken, password })).response.status, 200);
    assert.ok(await login("meherkaur"), "seed account password restored for repeated smoke runs");
  }
}

console.log("PASS: local SQLite social smoke, password reset, reel comments, activity/read state, posts/likes/comments/replies/bookmarks, stories/highlights, direct messaging across accounts, and ownership checks.");
