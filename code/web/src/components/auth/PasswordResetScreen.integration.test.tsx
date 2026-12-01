import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { completePasswordReset, requestPasswordReset } from "../../api";
import { PasswordResetScreen } from "./PasswordResetScreen";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return { ...actual, completePasswordReset: vi.fn(), requestPasswordReset: vi.fn() };
});

function renderReset() {
  return render(<MemoryRouter><PasswordResetScreen theme="light" onToggleTheme={() => undefined}/></MemoryRouter>);
}

afterEach(() => {
  window.history.replaceState({}, "", "/reset-password");
  vi.mocked(completePasswordReset).mockReset();
  vi.mocked(requestPasswordReset).mockReset();
});

describe("PasswordResetScreen integration", () => {
  it("shows a real local reset URL returned by the API", async () => {
    vi.mocked(requestPasswordReset).mockResolvedValueOnce({ ok: true, resetUrl: "http://localhost:5173/reset-password?token=local-token" });
    renderReset();
    await userEvent.type(screen.getByPlaceholderText("name@thapar.edu"), "student@thapar.edu");
    fireEvent.click(screen.getByRole("button", { name: "Request reset link" }));
    expect(await screen.findByRole("link", { name: "Open local reset link" })).toHaveAttribute("href", expect.stringContaining("token=local-token"));
    expect(screen.queryByText(/mock password-reset/i)).not.toBeInTheDocument();
  });

  it("submits a new password with the one-time reset token", async () => {
    vi.mocked(completePasswordReset).mockResolvedValueOnce();
    window.history.replaceState({}, "", "/reset-password?token=single-use-token");
    renderReset();
    await userEvent.type(screen.getByPlaceholderText("New password"), "correct horse battery");
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Password updated")).toBeInTheDocument();
    expect(completePasswordReset).toHaveBeenCalledWith("single-use-token", "correct horse battery");
  });
});
