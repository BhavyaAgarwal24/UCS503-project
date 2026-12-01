import { afterEach, describe, expect, it, vi } from "vitest";
import {
  authenticate,
  createBackendConversation,
  createBackendPost,
  loadBackendMessages,
  loadBackendProfile,
  loadBackendSession,
  sendBackendMessage,
  toggleBackendConnection,
  updateBackendProfile,
} from "./api";
import type { Post, UserProfile } from "./types/social";

const user: UserProfile = {
  id: "user-1", name: "Ananya Yadav", username: "ananya", email: "ananya@thapar.edu",
  avatar: "/avatar.webp", bio: "Student", branch: "Computer Science", year: "Third year",
  followers: 0, following: 0,
};
const post: Post = {
  id: 1001, author: user.name, handle: user.username, avatar: user.avatar, image: "/photo.webp",
  place: "TIET Campus", time: "Just now", caption: "Hello campus #TIET", likes: 0, comments: 0,
  tags: ["#TIET"], authorType: "student", context: "Computer Science · Third year",
};

afterEach(() => vi.unstubAllGlobals());

describe("backend API client", () => {
  it("sends login credentials and returns the server account", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(authenticate(user, { mode: "login", email: user.email, password: "secure123" })).resolves.toEqual(user);
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
      method: "POST", credentials: "include",
      body: JSON.stringify({ email: user.email, password: "secure123" }),
    }));
  });

  it("creates a persistent post and reports API errors", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ post }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Sign in to continue." }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createBackendPost({ caption: post.caption, image: post.image })).resolves.toEqual(post);
    expect(fetchMock).toHaveBeenCalledWith("/api/posts", expect.objectContaining({ method: "POST" }));
    await expect(createBackendPost({ caption: post.caption, image: post.image })).rejects.toThrow("Sign in to continue.");
  });

  it("restores the active server session", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 })));
    await expect(loadBackendSession()).resolves.toEqual(user);
  });

  it("completes Google-verified registration with the password and profile choices", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await authenticate(user, { mode: "google-register", password: "secure123" });
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/google/complete", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ ...user, password: "secure123" }),
    }));
  });

  it("shows a useful message when the API proxy returns an empty error response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    await expect(loadBackendSession()).rejects.toThrow("The API is unavailable");
  });

  it("loads a profile from the API by username", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadBackendProfile("bagarwal_be24")).resolves.toEqual(user);
    expect(fetchMock).toHaveBeenCalledWith("/api/users/bagarwal_be24", expect.any(Object));
  });

  it("saves profile changes to the authenticated server account", async () => {
    const updated = { ...user, avatar: "data:image/png;base64,Zm9v", name: "Ananya Updated" };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: updated }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(updateBackendProfile(updated)).resolves.toEqual(updated);
    expect(fetchMock).toHaveBeenCalledWith("/api/profile", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ name: updated.name, username: updated.username, bio: updated.bio, avatar: updated.avatar }),
    }));
  });

  it("persists a connection and supports two-way direct messages", async () => {
    const conversation = { id: 73, name: "Bhavya Agarwal", username: "bagarwal_be24", avatar: user.avatar, lastMessage: "hello", time: "Now", messages: [] };
    const message = { id: 9, text: "hello", mine: true, time: "Now" };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ connected: true, user, target: user }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ conversation }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ messages: [{ ...message, mine: false }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await toggleBackendConnection("bagarwal_be24");
    await createBackendConversation(["bagarwal_be24"]);
    await sendBackendMessage(conversation.id, { text: "hello" });
    await expect(loadBackendMessages(conversation.id)).resolves.toMatchObject([{ text: "hello", mine: false }]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/users/bagarwal_be24/connect",
      "/api/conversations",
      "/api/conversations/73/messages",
      "/api/conversations/73/messages",
    ]);
  });
});
