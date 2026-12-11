import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { NotificationProvider } from "@/context/NotificationContext";
import { NotificationBell } from "./NotificationBell";
import { MainLayout } from "@/layouts/MainLayout";
import { ThemeProvider } from "@/context/ThemeContext";

const mockGetNotifications = vi.fn();
const mockGetUnreadCount = vi.fn();
const mockMarkRead = vi.fn();
const mockMarkAllRead = vi.fn();

vi.mock("@/api/notification.api", () => ({
  notificationApi: {
    getNotifications: (...args: unknown[]) => mockGetNotifications(...args),
    getUnreadCount: (...args: unknown[]) => mockGetUnreadCount(...args),
    markRead: (...args: unknown[]) => mockMarkRead(...args),
    markAllRead: (...args: unknown[]) => mockMarkAllRead(...args),
  },
}));

const socketHandlers: Record<string, (...args: unknown[]) => void> = {};
const mockSocket = {
  on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
    socketHandlers[event] = cb;
  }),
  off: vi.fn((event: string) => {
    delete socketHandlers[event];
  }),
};

const mockConnectSocket = vi.fn((..._args: unknown[]) => mockSocket);
const mockDisconnectSocket = vi.fn();

vi.mock("@/lib/socket", () => ({
  connectSocket: (...args: unknown[]) => mockConnectSocket(...args),
  disconnectSocket: () => mockDisconnectSocket(),
}));

const mockAuthState = {
  user: { id: "user-1", name: "Aarav Patel", email: "aarav@example.com", role: "user" },
  token: "jwt-token-123",
  isLoading: false,
  isAuthenticated: true,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateUser: vi.fn(),
};

vi.mock("@/store/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

const sampleNotifications = [
  {
    id: "n1",
    userId: "user-1",
    title: "Course Approved",
    message: "Your course enrollment is confirmed.",
    category: "COURSE",
    isRead: false,
    isBroadcast: false,
    link: "/courses/c1",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "n2",
    userId: "user-1",
    title: "System Update",
    message: "New dark mode is available.",
    category: "SYSTEM",
    isRead: true,
    isBroadcast: true,
    link: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe("Notification system frontend integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(socketHandlers).forEach((k) => delete socketHandlers[k]);
    mockAuthState.isAuthenticated = true;
    mockAuthState.token = "jwt-token-123";
    mockAuthState.user = {
      id: "user-1",
      name: "Aarav Patel",
      email: "aarav@example.com",
      role: "user",
    };
  });

  it("renders unread badge, opens panel, marks individual and all notifications as read", async () => {
    mockGetNotifications.mockResolvedValue({
      data: {
        success: true,
        data: sampleNotifications,
        unreadCount: 1,
        meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
      },
    });
    mockMarkRead.mockResolvedValue({
      data: { success: true, data: { ...sampleNotifications[0], isRead: true } },
    });
    mockMarkAllRead.mockResolvedValue({
      data: { success: true, data: { unreadCount: 0 } },
    });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationBell />
        </NotificationProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("notification-unread-badge")).toHaveTextContent("1");
    });

    // Should not fire a duplicate getUnreadCount call when list response includes unreadCount
    expect(mockGetNotifications).toHaveBeenCalledTimes(1);
    expect(mockGetUnreadCount).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));

    expect(screen.getByText("Course Approved")).toBeInTheDocument();
    expect(screen.getByText("Your course enrollment is confirmed.")).toBeInTheDocument();
    expect(screen.getByText("System Update")).toBeInTheDocument();

    // Mark individual notification as read
    fireEvent.click(screen.getByRole("button", { name: 'Mark "Course Approved" as read' }));

    await waitFor(() => {
      expect(mockMarkRead).toHaveBeenCalledWith("n1");
      expect(screen.queryByTestId("notification-unread-badge")).not.toBeInTheDocument();
    });
  });

  it("handles mark-all-as-read and real-time socket events", async () => {
    mockGetNotifications.mockResolvedValue({
      data: {
        success: true,
        data: [
          sampleNotifications[0],
          { ...sampleNotifications[1], isRead: false },
        ],
        unreadCount: 2,
        meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
      },
    });
    mockMarkAllRead.mockResolvedValue({
      data: { success: true, data: { unreadCount: 0 } },
    });

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationBell />
        </NotificationProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("notification-unread-badge")).toHaveTextContent("2");
    });

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));
    fireEvent.click(screen.getByRole("button", { name: /Mark all read/i }));

    await waitFor(() => {
      expect(mockMarkAllRead).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("notification-unread-badge")).not.toBeInTheDocument();
    });

    // Real-time socket notification:new event updates list and badge
    act(() => {
      socketHandlers["notification:new"]?.({
        id: "n3",
        userId: "user-1",
        title: "Live Alert",
        message: "Arrived via socket",
        category: "ANNOUNCEMENT",
        isRead: false,
        isBroadcast: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId("notification-unread-badge")).toHaveTextContent("1");
      expect(screen.getByText("Live Alert")).toBeInTheDocument();
    });
  });

  it("displays loading, empty, and error states cleanly and supports retry", async () => {
    let resolveFirst: ((val: unknown) => void) | undefined;
    mockGetNotifications.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    );

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationBell />
        </NotificationProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));
    expect(screen.getByText("Loading notifications...")).toBeInTheDocument();

    resolveFirst?.({
      data: {
        success: true,
        data: [],
        unreadCount: 0,
        meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
      },
    });

    await waitFor(() => {
      expect(screen.getByText("You're all caught up!")).toBeInTheDocument();
    });

    // Simulate API failure on refresh
    mockGetNotifications.mockRejectedValueOnce({
      response: { data: { message: "Service unavailable" } },
    });

    fireEvent.click(screen.getByRole("button", { name: "Refresh notifications" }));

    await waitFor(() => {
      expect(screen.getByText("Could not load notifications")).toBeInTheDocument();
      expect(screen.getByText("Service unavailable")).toBeInTheDocument();
    });

    // Retry succeeds
    mockGetNotifications.mockResolvedValueOnce({
      data: {
        success: true,
        data: sampleNotifications,
        unreadCount: 1,
        meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(screen.getByText("Course Approved")).toBeInTheDocument();
    });
  });

  it("integrates NotificationProvider and NotificationBell into MainLayout only when authenticated", async () => {
    mockAuthState.isAuthenticated = false;
    mockAuthState.token = "";
    mockAuthState.user = null as unknown as typeof mockAuthState.user;

    const { unmount } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<div>Learner Dashboard</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("Learner Dashboard")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Notifications/i })).not.toBeInTheDocument();
    expect(mockGetNotifications).not.toHaveBeenCalled();
    unmount();

    // Now render authenticated and simulate API failure to verify dashboard does not crash
    mockAuthState.isAuthenticated = true;
    mockAuthState.token = "jwt-token-123";
    mockAuthState.user = {
      id: "user-1",
      name: "Aarav Patel",
      email: "aarav@example.com",
      role: "user",
    };
    mockGetNotifications.mockRejectedValueOnce(new Error("Network error"));

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<div>Learner Dashboard</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("Learner Dashboard")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /Notifications/i })).toHaveLength(1);
    });
  });
});
