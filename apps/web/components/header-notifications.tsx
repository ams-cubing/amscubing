"use client";

import { useGatedNavState } from "@workspace/auth/gated-session";
import { AmsHeaderNotifications } from "@workspace/ui/components/ams-header-notifications";
import type { AmsNavState } from "@workspace/ui/components/ams-gated-app-nav";

import {
  getNotificationInbox,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/_actions/notifications";

const NAV_STATE_ENDPOINT = "/api/nav-state";

export function HeaderNotifications() {
  const { state } = useGatedNavState<AmsNavState>(NAV_STATE_ENDPOINT);

  return (
    <AmsHeaderNotifications
      inbox={state?.user ? state.inbox : null}
      getInbox={getNotificationInbox}
      onMarkRead={markNotificationReadAction}
      onMarkAllRead={markAllNotificationsReadAction}
    />
  );
}
