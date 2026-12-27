"use client";

import {
  Bell,
  Check,
  CheckCheck,
  LoaderCircle,
  Menu,
  Search,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-notifications";
import { useAuth } from "@/lib/auth-context";

interface AppHeaderProps {
  onMenuClick: () => void;
  onSearchClick: () => void;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function formatNotificationDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getUnreadLabel(count: number): string {
  if (count > 99) {
    return "99+";
  }

  return String(count);
}

export function AppHeader({ onMenuClick, onSearchClick }: AppHeaderProps) {
  const pathname = usePathname();
  const { user, selectedOrganization } = useAuth();
  const [currentHash, setCurrentHash] = useState("");

  useEffect(() => {
    const updateHash = () => setCurrentHash(window.location.hash);

    updateHash();
    window.addEventListener("hashchange", updateHash);

    return () => {
      window.removeEventListener("hashchange", updateHash);
    };
  }, []);

  const organizationId = selectedOrganization?.id ?? "";
  const userId = user?.id ?? "";

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationPanelRef = useRef<HTMLDivElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);
  const notificationHeadingRef = useRef<HTMLHeadingElement>(null);

  const notificationsQuery = useNotifications(organizationId, userId);

  const markReadMutation = useMarkNotificationRead(organizationId, userId);

  const markAllMutation = useMarkAllNotificationsRead(organizationId, userId);

  const notifications = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  useEffect(() => {
    if (!notificationsOpen) {
      return;
    }

    notificationHeadingRef.current?.focus();

    function handlePointerDown(event: MouseEvent) {
      const target = event.target;

      if (
        target instanceof Node &&
        !notificationPanelRef.current?.contains(target) &&
        !notificationButtonRef.current?.contains(target)
      ) {
        setNotificationsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
        notificationButtonRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notificationsOpen]);

  const pageTitles: Record<string, string> = {
    "/": "Dashboard",
    "/orders": "Orders",
    "/products": "Products",
    "/customers": "Customers",
    "/inventory": "Inventory",
    "/payments": "Payments",
    "/reports": "Reports",
    "/members": "Members",
    "/settings": "Settings",
  };

  const pageTitle =
    pathname === "/" && currentHash === "#analytics"
      ? "Analytics"
      : pageTitles[pathname] ?? "OpsPulse";
  const initials = user ? getInitials(user.name) : "U";

  return (
    <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-border bg-white/95 px-5 backdrop-blur-md sm:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation menu"
          aria-controls="mobile-navigation"
          onClick={onMenuClick}
          className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 hover:bg-slate-50 lg:hidden"
        >
          <Menu size={18} />
        </button>

        <div className="hidden min-w-0 text-sm text-slate-400 sm:block">
          <span className="truncate">
            {selectedOrganization?.name ?? "Workspace"}
          </span>
          <span className="mx-2">/</span>
        </div>

        <span className="shrink-0 text-sm font-semibold text-slate-800">
          {pageTitle}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onSearchClick}
          aria-label="Open global search"
          className="hidden h-9 w-[230px] items-center gap-2 rounded-lg border border-border bg-slate-50 px-3 text-left transition hover:border-[#C9B9E8] hover:bg-[#F7F4FC] md:flex"
        >
          <Search size={15} className="shrink-0 text-slate-400" />
          <span className="truncate text-xs text-slate-400">
            Search anything...
          </span>
        </button>

        <button
          type="button"
          onClick={onSearchClick}
          aria-label="Open global search"
          className="flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:border-[#C9B9E8] hover:bg-[#F7F4FC] hover:text-[#7955C8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7955C8] focus-visible:ring-offset-2 md:hidden"
        >
          <Search size={17} />
        </button>

        <div className="relative" ref={notificationPanelRef}>
          <button
            ref={notificationButtonRef}
            type="button"
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} unread`
                : "Notifications"
            }
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            aria-controls="notification-panel"
            onClick={() => setNotificationsOpen((open) => !open)}
            className="relative flex size-9 items-center justify-center rounded-lg border border-border text-slate-600 transition hover:border-[#C9B9E8] hover:bg-[#F7F4FC] hover:text-[#7955C8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7955C8] focus-visible:ring-offset-2"
          >
            <Bell size={17} />

            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-[#7955C8] px-1 py-0.5 text-[9px] font-bold leading-none text-white"
              >
                {getUnreadLabel(unreadCount)}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <section
              id="notification-panel"
              role="dialog"
              aria-label="Notifications"
              aria-modal="false"
              className="absolute right-0 top-12 z-50 flex max-h-[min(520px,calc(100vh-100px))] w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-border bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <h2
                    ref={notificationHeadingRef}
                    tabIndex={-1}
                    className="text-sm font-semibold text-slate-900"
                  >
                    Notifications
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {unreadCount === 0
                      ? "You're all caught up"
                      : `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={unreadCount === 0 || markAllMutation.isPending}
                  onClick={() => markAllMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-[#7955C8] transition hover:bg-[#F7F4FC] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {markAllMutation.isPending ? (
                    <LoaderCircle size={13} className="animate-spin" />
                  ) : (
                    <CheckCheck size={13} />
                  )}
                  Mark all read
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {notificationsQuery.isPending ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
                    <LoaderCircle
                      size={17}
                      className="animate-spin text-[#7955C8]"
                    />
                    Loading notifications...
                  </div>
                ) : notificationsQuery.isError ? (
                  <div className="px-5 py-9 text-center">
                    <p role="alert" className="text-sm text-slate-600">
                      Unable to load notifications.
                    </p>
                    <button
                      type="button"
                      onClick={() => void notificationsQuery.refetch()}
                      className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-[#7955C8] hover:bg-[#F7F4FC]"
                    >
                      Try again
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-[#F7F4FC] text-[#7955C8]">
                      <Bell size={18} />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      No notifications yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Updates about orders and inventory will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {notifications.map((notification) => (
                      <li key={notification.id}>
                        <div
                          className={`flex gap-3 px-4 py-3 transition ${
                            notification.readAt ? "bg-white" : "bg-[#FAF8FE]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-1.5 size-2 shrink-0 rounded-full ${
                              notification.readAt
                                ? "bg-transparent"
                                : "bg-[#7955C8]"
                            }`}
                          />

                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-800">
                              {notification.title}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-slate-600">
                              {notification.message}
                            </p>
                            <p className="mt-1.5 text-[10px] text-slate-400">
                              {formatNotificationDate(notification.createdAt)}
                            </p>
                          </div>

                          {!notification.readAt && (
                            <button
                              type="button"
                              aria-label={`Mark "${notification.title}" as read`}
                              disabled={
                                markReadMutation.isPending &&
                                markReadMutation.variables === notification.id
                              }
                              onClick={() =>
                                markReadMutation.mutate(notification.id)
                              }
                              className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-[#F1ECFA] hover:text-[#7955C8] disabled:opacity-40"
                            >
                              {markReadMutation.isPending &&
                              markReadMutation.variables === notification.id ? (
                                <LoaderCircle
                                  size={14}
                                  className="animate-spin"
                                />
                              ) : (
                                <Check size={15} />
                              )}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-border px-4 py-2">
                <p className="text-center text-[10px] text-slate-400">
                  Showing the latest 20 notifications
                </p>
              </div>
            </section>
          )}
        </div>

        <div
          title={user?.name ?? "User"}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F1ECFA] text-xs font-bold text-[#7955C8]"
        >
          <span aria-hidden="true">{initials}</span>
          <span className="sr-only">Signed in as {user?.name ?? "User"}</span>
        </div>
      </div>
    </header>
  );
}
