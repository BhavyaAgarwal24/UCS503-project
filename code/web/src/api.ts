import type { Conversation, Message, Post, UserProfile } from "./types/social";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
export const apiUrl = (path: string) => `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;

export type AuthCredentials =
  | { mode: "login"; email: string; password: string }
  | { mode: "google-register"; password: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new Error("Can't reach the API. Start it in the api folder with npm run dev.");
  }
  const body = await response.text();
  let result: (T & { error?: string }) | undefined;
  if (body) {
    try {
      result = JSON.parse(body) as T & { error?: string };
    } catch {
      throw new Error(`The API returned an invalid response (HTTP ${response.status}). Restart the API and try again.`);
    }
  }
  if (!response.ok) {
    const message = result?.error ?? (response.status >= 500
      ? "The API is unavailable. Start or restart the backend in the api folder."
      : "The server could not complete this request.");
    throw new Error(message);
  }
  if (!result) throw new Error("The API returned an empty response. Restart the backend and try again.");
  return result;
}

export async function togglePostLike(id: number, liked: boolean): Promise<{ liked: boolean; likes: number }> {
  return request(`/posts/${id}/like`, { method: liked ? "DELETE" : "POST" });
}

export async function togglePostBookmark(id: number, saved: boolean): Promise<{ active: boolean }> {
  return request(`/posts/${id}/bookmark`, { method: saved ? "DELETE" : "POST" });
}

export async function togglePostArchive(id: number, archived: boolean): Promise<{ active: boolean }> {
  return request(`/posts/${id}/archive`, { method: archived ? "DELETE" : "POST" });
}

export async function loadBackendSavedPosts(): Promise<Post[]> {
  const result = await request<{ posts: Post[] }>("/posts/saved");
  return result.posts;
}

export async function loadBackendArchivedPosts(): Promise<Post[]> {
  const result = await request<{ posts: Post[] }>("/posts/archived");
  return result.posts;
}

export type BackendComment = {
  id: number;
  postId?: number;
  parentId?: number | null;
  text: string;
  time: string;
  author: Pick<UserProfile, "id" | "name" | "username" | "avatar">;
};

export async function loadBackendComments(postId: number): Promise<BackendComment[]> {
  return (await request<{ comments: BackendComment[] }>(`/posts/${postId}/comments`)).comments;
}

export async function createBackendComment(postId: number, text: string, parentId?: number): Promise<BackendComment> {
  return (await request<{ comment: BackendComment }>(`/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ text, parentId }) })).comment;
}

export async function updateBackendComment(id: number, text: string): Promise<BackendComment> {
  return (await request<{ comment: BackendComment }>(`/comments/${id}`, { method: "PATCH", body: JSON.stringify({ text }) })).comment;
}

export async function deleteBackendComment(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/comments/${id}`, { method: "DELETE" });
}

export type BackendStory = { id: number; username: string; name: string; avatar: string; image: string; mediaType: "image" | "video"; mine: boolean; own: boolean; viewed: boolean; views: number; highlighted: boolean; createdAt: string; expiresAt: string };
export async function loadBackendStories(): Promise<BackendStory[]> {
  return (await request<{ stories: BackendStory[] }>("/stories/feed")).stories;
}
export async function loadBackendHighlights(): Promise<BackendStory[]> {
  return (await request<{ stories: BackendStory[] }>("/stories/highlights")).stories;
}
export async function createBackendStory(input: { image: string; mediaType?: string }): Promise<BackendStory> {
  return (await request<{ story: BackendStory }>("/stories", { method: "POST", body: JSON.stringify(input) })).story;
}
export async function deleteBackendStory(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/stories/${id}`, { method: "DELETE" });
}
export async function updateBackendStory(id: number, image: string, mediaType = "image"): Promise<BackendStory> {
  return (await request<{ story: BackendStory }>(`/stories/${id}`, { method: "PATCH", body: JSON.stringify({ image, mediaType }) })).story;
}
export async function viewBackendStory(id: number): Promise<{ viewed: boolean; views: number }> {
  return request(`/stories/${id}/view`, { method: "POST" });
}
export async function toggleBackendStoryHighlight(id: number, highlighted: boolean): Promise<void> {
  await request<{ highlighted: boolean }>(`/stories/${id}/highlight`, { method: highlighted ? "DELETE" : "POST" });
}
export async function loadBackendStoryViewers(id: number): Promise<UserProfile[]> {
  return (await request<{ viewers: UserProfile[] }>(`/stories/${id}/views`)).viewers;
}

export type BackendReel = { id: number; creator: string; avatar: string; video: string; image: string; caption: string; likes: string; comments: string; audio: string; liked: boolean; saved: boolean; createdAt: string };
export async function loadBackendReels(cursor?: number): Promise<{ reels: BackendReel[]; nextCursor: number | null }> {
  const query = cursor ? `?cursor=${cursor}&limit=50` : "?limit=50";
  return request(`/reels${query}`);
}
export async function createBackendReel(input: { video: string; caption: string; thumbnail?: string; audio?: string }): Promise<BackendReel> {
  return (await request<{ reel: BackendReel }>("/reels", { method: "POST", body: JSON.stringify(input) })).reel;
}
export async function updateBackendReel(id: number, caption: string): Promise<BackendReel> {
  return (await request<{ reel: BackendReel }>(`/reels/${id}`, { method: "PATCH", body: JSON.stringify({ caption }) })).reel;
}
export async function deleteBackendReel(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/reels/${id}`, { method: "DELETE" });
}
export async function toggleBackendReelLike(id: number, liked: boolean): Promise<{ liked: boolean; likes: number }> {
  return request(`/reels/${id}/like`, { method: liked ? "DELETE" : "POST" });
}
export async function toggleBackendReelBookmark(id: number, saved: boolean): Promise<{ active: boolean }> {
  return request(`/reels/${id}/bookmark`, { method: saved ? "DELETE" : "POST" });
}
export async function loadBackendReelComments(id: number): Promise<BackendComment[]> {
  return (await request<{ comments: BackendComment[] }>(`/reels/${id}/comments`)).comments;
}
export async function createBackendReelComment(id: number, text: string): Promise<BackendComment> {
  return (await request<{ comment: BackendComment }>(`/reels/${id}/comments`, { method: "POST", body: JSON.stringify({ text }) })).comment;
}

export type BackendNotification = { id: number; user: string; username?: string; avatar: string; text: string; time: string; image?: string; follow?: boolean; read: boolean; type: string; postId?: number; reelId?: number };
export async function loadBackendNotifications(): Promise<BackendNotification[]> {
  return (await request<{ notifications: BackendNotification[] }>("/notifications")).notifications;
}
export async function loadBackendUnreadCount(): Promise<number> {
  return (await request<{ count: number }>("/notifications/unread-count")).count;
}
export async function markBackendNotificationRead(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/notifications/${id}/read`, { method: "PATCH" });
}
export async function markAllBackendNotificationsRead(): Promise<void> {
  await request<{ updated: number }>("/notifications/read-all", { method: "PATCH" });
}
export async function deleteBackendNotification(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/notifications/${id}`, { method: "DELETE" });
}

export async function authenticate(
  profile: UserProfile,
  credentials: AuthCredentials,
): Promise<UserProfile> {
  const route = credentials.mode === "google-register" ? "/auth/google/complete" : "/auth/login";
  const body = credentials.mode === "login"
    ? { email: credentials.email, password: credentials.password }
    : { ...profile, password: credentials.password };
  const result = await request<{ user: UserProfile }>(route, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return result.user;
}

export async function loadGoogleRegistration(): Promise<{ name: string; email: string }> {
  return request<{ name: string; email: string }>("/auth/google/registration");
}

export async function requestPasswordReset(email: string): Promise<{ ok: true; resetUrl?: string }> {
  return request("/auth/password-reset/request", { method: "POST", body: JSON.stringify({ email }) });
}

export async function completePasswordReset(token: string, password: string): Promise<void> {
  await request<{ ok: true }>("/auth/password-reset/complete", { method: "POST", body: JSON.stringify({ token, password }) });
}

export async function loadBackendProfile(username: string): Promise<UserProfile> {
  const result = await request<{ user: UserProfile }>(`/users/${encodeURIComponent(username)}`);
  return result.user;
}

export async function updateBackendProfile(profile: UserProfile): Promise<UserProfile> {
  const result = await request<{ user: UserProfile }>("/profile", {
    method: "PATCH",
    body: JSON.stringify({
      name: profile.name,
      username: profile.username,
      bio: profile.bio,
      avatar: profile.avatar,
    }),
  });
  return result.user;
}

export type ConnectionResult = { connected: boolean; user: UserProfile; target: UserProfile };

export async function loadBackendPeople(): Promise<UserProfile[]> {
  const result = await request<{ users: UserProfile[] }>("/users");
  return result.users;
}

export async function loadBackendConnections(): Promise<string[]> {
  const result = await request<{ usernames: string[] }>("/connections");
  return result.usernames;
}

export async function loadBackendConnectionPeople(
  username: string,
  type: "followers" | "following",
): Promise<UserProfile[]> {
  const result = await request<{ users: UserProfile[] }>(`/users/${encodeURIComponent(username)}/connections?type=${type}`);
  return result.users;
}

export async function toggleBackendConnection(username: string): Promise<ConnectionResult> {
  return request<ConnectionResult>(`/users/${encodeURIComponent(username)}/connect`, { method: "POST" });
}

export async function loadBackendConversations(): Promise<Conversation[]> {
  const result = await request<{ conversations: Conversation[] }>("/conversations");
  return result.conversations;
}

export async function createBackendConversation(usernames: string[], name?: string): Promise<Conversation> {
  const result = await request<{ conversation: Conversation }>("/conversations", {
    method: "POST",
    body: JSON.stringify({ usernames, name }),
  });
  return result.conversation;
}

export async function loadBackendMessages(conversationId: number): Promise<Message[]> {
  const result = await request<{ messages: Message[] }>(`/conversations/${conversationId}/messages`);
  return result.messages;
}

export async function sendBackendMessage(
  conversationId: number,
  input: { text: string; image?: string },
): Promise<Message> {
  const result = await request<{ message: Message }>(`/conversations/${conversationId}/messages`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.message;
}

export async function loadBackendPosts(): Promise<Post[]> {
  const result = await request<{ posts: Post[] }>("/posts/feed");
  return result.posts;
}

export async function loadBackendSession(): Promise<UserProfile | null> {
  const result = await request<{ user: UserProfile | null }>("/auth/session");
  return result.user;
}

export async function createBackendPost(input: { caption: string; image: string }): Promise<Post> {
  const result = await request<{ post: Post }>("/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.post;
}

export async function updateBackendPost(id: number, caption: string): Promise<Post> {
  const result = await request<{ post: Post }>(`/posts/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ caption }),
  });
  return result.post;
}

export async function deleteBackendPost(id: number): Promise<void> {
  await request<{ ok: boolean }>(`/posts/${id}`, { method: "DELETE" });
}
