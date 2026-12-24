import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Profile from "./Profile";

const { mockUseAuth } = vi.hoisted(() => ({ mockUseAuth: vi.fn() }));

vi.mock("@/store/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/api/profile.api", () => ({
  profileApi: {
    updateProfile: vi.fn(),
    updateAvatar: vi.fn(),
    updatePassword: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const loadedUser = {
  id: "user-1",
  name: "Test User",
  email: "test@lms.com",
  role: "user",
  bio: "Hello, I love learning.",
  avatar: null,
};

describe("Profile page - restoring profile data after refresh", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it("fills name and bio when user data loads after the first render", () => {
    // Page refresh: the user is not loaded yet
    mockUseAuth.mockReturnValue({ user: null, updateUser: vi.fn() });
    const { rerender } = render(<Profile />);

    // /auth/me finishes and the user is available
    mockUseAuth.mockReturnValue({ user: loadedUser, updateUser: vi.fn() });
    rerender(<Profile />);

    expect(screen.getByDisplayValue("Test User")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Hello, I love learning.")).toBeInTheDocument();
  });

  it("shows an empty bio field when the saved bio is null", () => {
    mockUseAuth.mockReturnValue({
      user: { ...loadedUser, bio: null },
      updateUser: vi.fn(),
    });
    render(<Profile />);

    expect(screen.getByDisplayValue("Test User")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Tell us a little bit/i)).toHaveValue("");
  });
});