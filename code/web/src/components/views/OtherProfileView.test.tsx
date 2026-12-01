import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { demoUser } from "../../data/mockData";
import type { UserProfile } from "../../types/social";
import { OtherProfileView } from "./OtherProfileView";

const profile: UserProfile = {
  ...demoUser,
  id: "user-bhavya",
  name: "Bhavya Agarwal",
  username: "bagarwal_be24",
  email: "",
  avatar: "/avatar-blank.svg",
  branch: "Computer Engineering",
  year: "Second year",
};

afterEach(() => vi.unstubAllGlobals());

describe("OtherProfileView", () => {
  it("loads a registered account profile from the API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: profile }), { status: 200 })));
    render(
      <MemoryRouter initialEntries={["/profile/bagarwal_be24"]}>
        <Routes>
          <Route path="/profile/:username" element={<OtherProfileView currentUser={demoUser} posts={[]} following={new Set()} onFollow={async () => null} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((await screen.findAllByRole("heading", { name: "Bhavya Agarwal" })).length).toBe(2);
    expect(screen.getByText("@bagarwal_be24")).toBeInTheDocument();
  });
});
