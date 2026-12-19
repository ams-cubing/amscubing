"use client";

import { useGatedNavState } from "@workspace/auth/gated-session";

import type {
  AmsAccountMenuUrls,
  AmsAccountUser,
  AmsOrganizationAccess,
} from "@workspace/ui/components/ams-account-menu";
import { AmsAppNav } from "@workspace/ui/components/ams-app-nav";
import {
  AmsHeaderNotifications,
  type AmsInbox,
} from "@workspace/ui/components/ams-header-notifications";
import { AmsAppSubnav } from "@workspace/ui/components/ams-app-subnav";
import type { AmsNavItemLabel } from "@workspace/ui/components/ams-site-nav";

/** Signed-in nav data returned by each app's `/api/nav-state` route. */
export type AmsNavState = {
  user: AmsAccountUser;
  showBoardsLink: boolean;
  organizationAccess?: AmsOrganizationAccess;
  inbox: AmsInbox | null;
  /** Subnav: staff-only links. */
  canManage?: boolean;
  /** Calendar: delegate panel badge. */
  isDelegate?: boolean;
  delegateBadgeCount?: number;
};

type NavLink = { label: string; href: string };

/**
 * AMS header whose signed-in parts load after the page renders. Anonymous
 * visitors (no sign-in hint cookie) send no request.
 */
export function AmsGatedAppNav({
  active,
  endpoint,
  urls,
  onSignOut,
  getInbox,
  onMarkRead,
  onMarkAllRead,
}: {
  active?: AmsNavItemLabel | null;
  endpoint: string;
  urls: AmsAccountMenuUrls;
  onSignOut?: () => void | Promise<void>;
  getInbox: () => Promise<AmsInbox>;
  onMarkRead: (id: number) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
}) {
  const { state, isPending } = useGatedNavState<AmsNavState>(endpoint);
  const user = state?.user ?? null;

  return (
    <AmsAppNav
      active={active}
      user={user}
      isPending={isPending}
      showBoardsLink={state?.showBoardsLink ?? false}
      organizationAccess={state?.organizationAccess}
      unreadByApp={state?.inbox?.unreadByApp}
      actions={
        user ? (
          <AmsHeaderNotifications
            inbox={state?.inbox ?? null}
            getInbox={getInbox}
            onMarkRead={onMarkRead}
            onMarkAllRead={onMarkAllRead}
          />
        ) : null
      }
      urls={urls}
      onSignOut={onSignOut}
    />
  );
}

/** App subnav whose signed-in links load after the page renders. */
export function AmsGatedAppSubnav({
  endpoint,
  title,
  label,
  publicLinks,
  signedInLinks = [],
  staffLinks = [],
}: {
  endpoint: string;
  title: string;
  label: string;
  publicLinks: NavLink[];
  signedInLinks?: NavLink[];
  staffLinks?: NavLink[];
}) {
  const { state } = useGatedNavState<AmsNavState>(endpoint);
  const links = [
    ...publicLinks,
    ...(state?.user ? signedInLinks : []),
    ...(state?.canManage ? staffLinks : []),
  ];

  return <AmsAppSubnav title={title} label={label} links={links} />;
}
