import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Reel } from "../../types/social";
import { ReelsView } from "./ReelsView";
import { createBackendReelComment, loadBackendReelComments } from "../../api";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return { ...actual, createBackendReelComment: vi.fn(), loadBackendReelComments: vi.fn() };
});

const testReels: Reel[] = [
  { id: 1, creator: "owasp.tiet", avatar: "/images/coding.webp", image: "/images/coding.webp", caption: "OWASP campus security session", likes: "42", comments: "8", audio: "OWASP TIET security session" },
  { id: 2, creator: "mudra.tiet", avatar: "/images/event.webp", image: "/images/event.webp", video: "/videos/campus-reel.mp4", caption: "MUDRA rehearsal", likes: "31", comments: "5", audio: "MUDRA rehearsal mix" },
  { id: 3, creator: "ccs.tiet", avatar: "/images/dev.webp", image: "/images/dev.webp", caption: "CCS build room", likes: "28", comments: "4", audio: "CCS build-room audio" },
];

function renderReels(onCommentCreated = vi.fn()) {
  return render(
    <ReelsView username="student" reels={testReels} following={new Set()} onFollow={() => undefined} onLike={() => undefined} onSave={() => undefined} onCommentCreated={onCommentCreated} onShare={() => undefined} onEdit={() => undefined} onDelete={() => undefined} />,
  );
}

describe("ReelsView controls", () => {
  it("shows sound attribution without external links or embeds", () => {
    const { container } = renderReels();
    expect(screen.getByLabelText("Sound: OWASP TIET security session")).toBeInTheDocument();
    expect(container.querySelector("a[href^='http']")).not.toBeInTheDocument();
    expect(container.querySelector("iframe")).not.toBeInTheDocument();
  });

  it("starts on playable media when a video is available", () => {
    renderReels();
    expect(screen.getAllByTestId("reel-card")[0].querySelector("video")).not.toBeNull();
  });

  it("provides previous and next reel buttons", async () => {
    renderReels();
    const feed = screen.getByTestId("reels-feed");
    const scrollTo = vi.fn();
    Object.defineProperty(feed, "clientHeight", { configurable: true, value: 700 });
    Object.defineProperty(feed, "scrollTo", { configurable: true, value: scrollTo });
    expect(screen.getByRole("button", { name: "Previous reel" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next reel" }));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 700, behavior: "auto" }));
  });

  it("does not show a reel position counter", () => {
    renderReels();
    expect(screen.queryByText(/1\s*\/\s*3/)).not.toBeInTheDocument();
  });

  it("loads and adds persistent comments for the selected reel", async () => {
    vi.mocked(loadBackendReelComments).mockResolvedValueOnce([{ id: 11, text: "Existing comment", time: "1m", author: { id: "user-a", name: "Aarav", username: "aaravmehta", avatar: "/avatar-blank.svg" } }]);
    vi.mocked(createBackendReelComment).mockResolvedValueOnce({ id: 12, text: "New reply", time: "Now", author: { id: "user-a", name: "Aarav", username: "aaravmehta", avatar: "/avatar-blank.svg" } });
    const onCommentCreated = vi.fn();
    renderReels(onCommentCreated);
    fireEvent.click(screen.getAllByRole("button", { name: "Open comments" })[0]);
    expect(await screen.findByText("Existing comment")).toBeInTheDocument();
    expect(loadBackendReelComments).toHaveBeenCalledWith(2);
    fireEvent.change(screen.getByPlaceholderText("Add a comment"), { target: { value: "New reply" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("New reply")).toBeInTheDocument();
    expect(createBackendReelComment).toHaveBeenCalledWith(2, "New reply");
    expect(onCommentCreated).toHaveBeenCalledWith(2);
  });
});
