import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/store/AuthContext";
import { notificationApi, type NotificationItem } from "@/api/notification.api";
import { connectSocket, disconnectSocket } from "../../lib/socket";

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

const PAGE_SIZE = 20;

const getErrorMessage = (err: unknown, fallback: string): string => {
  if (typeof err === "object" && err !== null) {
    const axiosErr = err as {
      response?: { data?: { message?: string; error?: string } };
      message?: string;
    };
    return (
      axiosErr.response?.data?.message ||
      axiosErr.response?.data?.error ||
      axiosErr.message ||
      fallback
    );
  }
  return fallback;
};

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, token } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const pageRef = useRef(1);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const notificationsRef = useRef<NotificationItem[]>([]);
  const unreadCountRef = useRef(0);
  const markingIdsRef = useRef<Set<string>>(new Set());
  const markingAllRef = useRef(false);

  notificationsRef.current = notifications;
  unreadCountRef.current = unreadCount;

  const loadPage = useCallback(async (pageNumber: number, replace: boolean, force = false) => {
    if (inFlightRef.current && !force) return;

    const seq = ++requestSeqRef.current;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const res = await notificationApi.getNotifications(pageNumber, PAGE_SIZE);
      if (seq !== requestSeqRef.current) return;

      const payload = res.data;
      const items = Array.isArray(payload?.data) ? payload.data : [];
      const meta = payload?.meta;

      if (typeof payload?.unreadCount === "number") {
        setUnreadCount(payload.unreadCount);
      } else {
        try {
          const countRes = await notificationApi.getUnreadCount();
          if (seq === requestSeqRef.current && typeof countRes.data?.data?.unreadCount === "number") {
            setUnreadCount(countRes.data.data.unreadCount);
          }
        } catch {
          // Ignore fallback count failure if list succeeded
        }
      }

      setNotifications((prev) => {
        if (replace) return items;
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNew = items.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNew];
      });

      if (meta && typeof meta.page === "number" && typeof meta.totalPages === "number") {
        setHasMore(meta.page < meta.totalPages);
        pageRef.current = meta.page;
      } else {
        setHasMore(false);
        pageRef.current = pageNumber;
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err, "Unable to load notifications."));
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        setIsLoading(false);
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    await loadPage(1, true, true);
  }, [loadPage]);

  const loadMore = useCallback(async () => {
    if (inFlightRef.current || !hasMore) return;
    await loadPage(pageRef.current + 1, false);
  }, [hasMore, loadPage]);

  const markAsRead = useCallback(async (id: string) => {
    if (!id || markingIdsRef.current.has(id)) return;

    const existing = notificationsRef.current.find((n) => n.id === id);
    if (existing?.isRead) return;

    markingIdsRef.current.add(id);
    try {
      const res = await notificationApi.markRead(id);
      const updated = res?.data?.data as Partial<NotificationItem> | undefined;

      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, ...(updated || {}), isRead: true } : n))
      );
      if (!existing || !existing.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to mark notification as read."));
    } finally {
      markingIdsRef.current.delete(id);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    if (markingAllRef.current) return;
    if (unreadCountRef.current === 0 && !notificationsRef.current.some((n) => !n.isRead)) {
      return;
    }

    markingAllRef.current = true;
    try {
      const res = await notificationApi.markAllRead();
      const serverUnread = res?.data?.data?.unreadCount;
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(typeof serverUnread === "number" ? serverUnread : 0);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to mark all notifications as read."));
    } finally {
      markingAllRef.current = false;
    }
  }, []);

  // Connect the socket + fetch initial state whenever the user logs in;
  // tear both down on logout.
  useEffect(() => {
    if (!isAuthenticated || !token) {
      requestSeqRef.current += 1;
      inFlightRef.current = false;
      disconnectSocket();
      setNotifications([]);
      setUnreadCount(0);
      setError(null);
      setIsLoading(false);
      setHasMore(false);
      pageRef.current = 1;
      return;
    }

    void loadPage(1, true, true);

    let socket: ReturnType<typeof connectSocket> | null = null;
    try {
      socket = connectSocket(token);
    } catch {
      return;
    }

    const onNew = (notification: NotificationItem) => {
      if (!notification?.id) return;
      const alreadyExists = notificationsRef.current.some((n) => n.id === notification.id);
      if (!alreadyExists) {
        setNotifications((prev) => [notification, ...prev]);
        if (!notification.isRead) {
          setUnreadCount((c) => c + 1);
        }
      }
    };

    const onBroadcast = () => {
      // The DB row is already persisted server-side; refresh to pick up the
      // real id/userId rather than rendering a synthetic optimistic entry.
      void loadPage(1, true, true);
    };

    const onRead = ({ id }: { id: string }) => {
      const wasUnread = notificationsRef.current.some((n) => n.id === id && !n.isRead);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      if (wasUnread) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    };

    const onReadAll = () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    };

    const onCount = ({ unreadCount: count }: { unreadCount: number }) => {
      if (typeof count === "number") {
        setUnreadCount(count);
      }
    };

    socket.on("notification:new", onNew);
    socket.on("notification:broadcast", onBroadcast);
    socket.on("notification:read", onRead);
    socket.on("notification:read-all", onReadAll);
    socket.on("notification:count", onCount);

    return () => {
      socket?.off("notification:new", onNew);
      socket?.off("notification:broadcast", onBroadcast);
      socket?.off("notification:read", onRead);
      socket?.off("notification:read-all", onReadAll);
      socket?.off("notification:count", onCount);
    };
  }, [isAuthenticated, token, loadPage]);

  useEffect(() => {
    return () => {
      disconnectSocket();
    };
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isLoading,
        error,
        hasMore,
        loadMore,
        markAsRead,
        markAllAsRead,
        refresh,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within a NotificationProvider");
  return ctx;
};
