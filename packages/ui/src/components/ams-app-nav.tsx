"use client";

import type { ReactNode } from "react";

import {
  AmsAccountMenu,
  type AmsAccountMenuUrls,
  type AmsAccountUser,
  type AmsOrganizationAccess,
  type AmsUnreadByApp,
} from "@workspace/ui/components/ams-account-menu";
import {
  AmsSiteNav,
  type AmsNavItemLabel,
} from "@workspace/ui/components/ams-site-nav";

/** AMS header with the shared account menu, for apps that sign out through a server action. */
export function AmsAppNav({
  active = null,
  user,
  isPending = false,
  showBoardsLink = false,
  unreadByApp,
  actions,
  urls,
  onSignOut,
  organizationAccess,
}: {
  active?: AmsNavItemLabel | null;
  user: AmsAccountUser | null;
  isPending?: boolean;
  showBoardsLink?: boolean;
  unreadByApp?: AmsUnreadByApp;
  actions?: ReactNode;
  urls: AmsAccountMenuUrls;
  onSignOut?: () => void | Promise<void>;
  organizationAccess?: AmsOrganizationAccess;
}) {
  return (
    <AmsSiteNav
      active={active}
      webUrl={urls.webUrl}
      actions={actions}
      account={
        <AmsAccountMenu
          user={user}
          isPending={isPending}
          showBoardsLink={showBoardsLink}
          unreadByApp={unreadByApp}
          urls={urls}
          organizationAccess={organizationAccess}
          onSignOut={
            onSignOut
              ? async () => {
                  await onSignOut();
                }
              : undefined
          }
        />
      }
    />
  );
}
