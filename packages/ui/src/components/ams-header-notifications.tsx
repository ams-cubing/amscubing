"use client";

import {
  NotificationInbox,
  type NotificationInboxItem,
} from "@workspace/ui/components/notification-inbox";

export type AmsInbox = {
  items: NotificationInboxItem[];
  unreadCount: number;
  unreadByApp?: Record<string, number>;
};

/**
 * Bell for the navy AMS header. The inbox comes from the app's nav-state
 * request, so nothing is loaded on the server while rendering the page.
 */
export function AmsHeaderNotifications({
  inbox,
  getInbox,
  onMarkRead,
  onMarkAllRead,
}: {
  inbox: AmsInbox | null;
  getInbox: () => Promise<AmsInbox>;
  onMarkRead: (id: number) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
}) {
  if (!inbox) return null;

  return (
    <div className="[&_button]:text-white [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
      <NotificationInbox
        items={inbox.items}
        unreadCount={inbox.unreadCount}
        onMarkRead={onMarkRead}
        onMarkAllRead={onMarkAllRead}
        onRefresh={getInbox}
      />
    </div>
  );
}
