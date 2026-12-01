import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoUser, posts } from "../../data/mockData";
import { ProfileView } from "./ProfileView";

const props = {
  user: demoUser,
  posts,
  savedIds: new Set<number>(),
  onSettings: vi.fn(),
  onOpenPost: vi.fn(),
  onFollowers: vi.fn(),
  onFollowing: vi.fn(),
  onManageStories: vi.fn(),
  highlights: [],
};

describe("ProfileView", () => {
  it("opens an actual contribution and shows honest empty collaboration state", () => {
    render(<ProfileView {...props} />);
    const ownPost = posts.find((post) => post.handle === demoUser.username);
    if (!ownPost) throw new Error("Expected a demo post owned by the demo user");
    fireEvent.click(screen.getByRole("button", { name: /open contribution/i }));
    expect(props.onOpenPost).toHaveBeenCalledWith(ownPost.id);

    fireEvent.click(screen.getByRole("button", { name: /collaborations/i }));
    expect(screen.getByRole("heading", { name: "No collaborations yet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /open contribution/i })).not.toBeInTheDocument();
  });
});
