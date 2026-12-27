"use client";

import { useGatedNavState } from "@workspace/auth/gated-session";
import type { AmsNavState } from "@workspace/ui/components/ams-gated-app-nav";

import { CalendarAppNav } from "@/components/calendar-app-nav";

/** Calendar subnav; the delegate badge loads only for signed-in delegates. */
export function CalendarAppNavLive() {
  const { state } = useGatedNavState<AmsNavState>("/api/nav-state");

  return (
    <CalendarAppNav
      isSignedIn={Boolean(state?.user)}
      isDelegate={state?.isDelegate ?? false}
      delegateBadgeCount={state?.delegateBadgeCount ?? 0}
    />
  );
}
