import {
  NotificationInbox,
  type NotificationInboxItem,
} from "@workspace/ui/components/notification-inbox";

type Inbox = {
  items: NotificationInboxItem[];
  unreadCount: number;
  unreadByApp?: Record<string, number>;
};

/** Server component: loads the inbox and renders it styled for the navy AMS header. */
export async function AmsHeaderNotifications({
  getInbox,
  initialInbox,
  onMarkRead,
  onMarkAllRead,
}: {
  getInbox: () => Promise<Inbox>;
  /** When the layout already loaded the inbox (e.g. for unreadByApp). */
  initialInbox?: Inbox | null;
  onMarkRead: (id: number) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
}) {
  let inbox: Inbox | null = initialInbox ?? null;
  if (!inbox) {
    try {
      inbox = await getInbox();
    } catch {
      return null;
    }
  }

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
