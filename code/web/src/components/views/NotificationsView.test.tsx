import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoUser } from "../../data/mockData";
import { NotificationsView } from "./NotificationsView";

const notification = {
  id: 1,
  user: "Aarav Mehta",
  username: "aaravmehta",
  avatar: "/avatar-blank.svg",
  text: "connected with you",
  time: "now",
  follow: true,
  read: false,
  type: "follow",
};

describe("NotificationsView connection action", () => {
  it("shows success after connecting and prevents toggling the connection off", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ notifications: [notification] }))));
    const onFollow = vi.fn().mockResolvedValue({ connected: true, user: demoUser, target: { ...demoUser, id: "aarav", username: "aaravmehta" } });
    render(<NotificationsView onFollow={onFollow} following={new Set()} />);

    const button = await screen.findByRole("button", { name: "Connect" });
    fireEvent.click(button);
    expect(await screen.findByRole("button", { name: "Connected" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Connected" }));
    expect(onFollow).toHaveBeenCalledTimes(1);
  });
});
