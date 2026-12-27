import { Link } from "react-router-dom";
import { AlertCircle, Bell, Check, CheckCheck, Loader2, RefreshCw } from "lucide-react";
import { useNotifications } from "@/context/NotificationContext";
import { getCategoryStyle } from "./categoryStyles";
import type { NotificationItem } from "@/api/notification.api";

const timeAgo = (iso: string) => {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return "";
  const diffMs = Math.max(0, Date.now() - timestamp);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

const NotificationRow = ({
  notification,
  onRead,
  onNavigate,
}: {
  notification: NotificationItem;
  onRead: (id: string) => void;
  onNavigate: () => void;
}) => {
  const style = getCategoryStyle(notification.category);
  const Icon = style.icon;

  const content = (
    <div
      onClick={() => {
        if (!notification.isRead) onRead(notification.id);
        if (notification.link) onNavigate();
      }}
      className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors hover:bg-muted/40 ${
        notification.isRead ? "opacity-75" : "bg-primary/5"
      }`}
    >
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
        style={{ background: style.bg, color: style.color }}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p
            className={`text-sm truncate ${
              notification.isRead ? "font-normal text-foreground/80" : "font-semibold text-foreground"
            }`}
          >
            {notification.title}
          </p>
          {!notification.isRead && (
            <span
              className="w-2 h-2 rounded-full bg-primary shrink-0"
              aria-label="Unread"
            />
          )}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{notification.message}</p>
        <p className="text-[10px] text-muted-foreground/70 mt-1">{timeAgo(notification.createdAt)}</p>
      </div>
      {!notification.isRead && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRead(notification.id);
          }}
          aria-label={`Mark "${notification.title}" as read`}
          title="Mark as read"
          className="shrink-0 mt-0.5 p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  if (!notification.link) {
    return <div>{content}</div>;
  }

  if (/^https?:\/\//i.test(notification.link)) {
    return (
      <a href={notification.link} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    );
  }

  return <Link to={notification.link}>{content}</Link>;
};

export const NotificationPanel = ({ onClose }: { onClose: () => void }) => {
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    hasMore,
    loadMore,
    markAsRead,
    markAllAsRead,
    refresh,
  } = useNotifications();

  const hasUnread = unreadCount > 0 || notifications.some((n) => !n.isRead);

  return (
    <div
      role="dialog"
      aria-label="Notifications panel"
      className="w-[380px] max-w-[90vw] glass-card border border-border/70 shadow-xl overflow-hidden bg-background/95 backdrop-blur-xl rounded-xl"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div>
          <h3 className="font-display font-semibold text-sm">Notifications</h3>
          {unreadCount > 0 && (
            <p className="text-xs text-muted-foreground">{unreadCount} unread</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {hasUnread && (
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              disabled={isLoading}
              className="flex items-center gap-1.5 text-xs text-secondary hover:text-primary transition-colors disabled:opacity-50"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isLoading}
            aria-label="Refresh notifications"
            title="Refresh"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && notifications.length > 0 && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-4 py-2 bg-destructive/10 text-destructive text-xs border-b border-destructive/20"
        >
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="shrink-0 font-semibold underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="max-h-[420px] overflow-y-auto divide-y divide-border/50">
        {isLoading && notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-xs">Loading notifications...</p>
          </div>
        ) : error && notifications.length === 0 ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center py-10 text-center px-6"
          >
            <AlertCircle className="w-9 h-9 text-destructive/70 mb-2.5" />
            <p className="text-sm font-medium text-foreground">Could not load notifications</p>
            <p className="text-xs text-muted-foreground mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-4 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Try again
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-6">
            <Bell className="w-10 h-10 text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">You're all caught up!</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              New notifications will show up here in real time.
            </p>
          </div>
        ) : (
          <>
            {notifications.map((n) => (
              <NotificationRow
                key={n.id}
                notification={n}
                onRead={(id) => void markAsRead(id)}
                onNavigate={onClose}
              />
            ))}
            {hasMore && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={isLoading}
                className="w-full py-3 text-xs text-secondary hover:text-primary transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Load more"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default NotificationPanel;
