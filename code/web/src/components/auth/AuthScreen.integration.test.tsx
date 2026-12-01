import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadGoogleRegistration } from "../../api";
import { AuthScreen } from "./AuthScreen";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return { ...actual, loadGoogleRegistration: vi.fn() };
});

function renderAuth(onAuthenticated = vi.fn()) {
  render(
    <MemoryRouter>
      <AuthScreen
        theme="light"
        onToggleTheme={() => undefined}
        onAuthenticated={onAuthenticated}
      />
    </MemoryRouter>,
  );
  return onAuthenticated;
}

afterEach(() => {
  window.history.replaceState({}, "", "/");
  vi.mocked(loadGoogleRegistration).mockReset();
});

describe("AuthScreen integration", () => {
  it("blocks sign-in with a personal email address", async () => {
    const user = userEvent.setup();
    const onAuthenticated = renderAuth();

    await user.type(screen.getByPlaceholderText("TIET email"), "student@gmail.com");
    await user.type(screen.getByPlaceholderText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^Sign in$/ }));

    expect(
      screen.getByText("Enter a valid Thapar ID ending exactly in @thapar.edu."),
    ).toBeInTheDocument();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("blocks a Thapar subdomain during sign-in", async () => {
    const user = userEvent.setup();
    const onAuthenticated = renderAuth();

    await user.type(screen.getByPlaceholderText("TIET email"), "student@cs.thapar.edu");
    await user.type(screen.getByPlaceholderText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^Sign in$/ }));

    expect(
      screen.getByText("Enter a valid Thapar ID ending exactly in @thapar.edu."),
    ).toBeInTheDocument();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("signs in with a normalized institutional email", async () => {
    const user = userEvent.setup();
    const onAuthenticated = renderAuth();

    await user.type(screen.getByPlaceholderText("TIET email"), "STUDENT@THAPAR.EDU");
    await user.type(screen.getByPlaceholderText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^Sign in$/ }));

    expect(onAuthenticated).toHaveBeenCalledOnce();
    expect(onAuthenticated.mock.calls[0][0].email).toBe("student@thapar.edu");
  });

  it("requires Google verification before creating an account", async () => {
    const user = userEvent.setup();
    const onAuthenticated = renderAuth();

    await user.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.queryByPlaceholderText("Full name")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("name@thapar.edu")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Verify and continue/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue with Google/ })).toBeInTheDocument();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("completes verified Google registration and profile onboarding", async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    vi.mocked(loadGoogleRegistration).mockResolvedValueOnce({ name: "Ananya Yadav", email: "ananya@thapar.edu" });
    window.history.replaceState({}, "", "/?google_registration=complete");
    renderAuth(onAuthenticated);
    await screen.findByText("Google verified: ananya@thapar.edu");
    await user.type(screen.getByPlaceholderText("Create password"), "secure123");
    await user.click(screen.getByRole("button", { name: /Set password and continue/ }));
    await user.clear(screen.getByPlaceholderText("username"));
    await user.type(screen.getByPlaceholderText("username"), "ananyayadav");
    await user.selectOptions(screen.getByLabelText("Year"), "Third year");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(onAuthenticated).toHaveBeenCalledOnce();
    expect(onAuthenticated.mock.calls[0][0]).toMatchObject({
      name: "Ananya Yadav",
      username: "ananyayadav",
      email: "ananya@thapar.edu",
      year: "Third year",
      avatar: "/avatar-blank.svg",
    });
    expect(onAuthenticated.mock.calls[0][1]).toMatchObject({ mode: "google-register", password: "secure123" });
    window.history.replaceState({}, "", "/");
  });

  it("offers Google OAuth in registration and keeps it off sign-in", async () => {
    const user = userEvent.setup();
    renderAuth();
    expect(screen.queryByRole("button", { name: /Continue with Google/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.getByRole("button", { name: /Continue with Google/ })).toBeInTheDocument();
  });
});
