"use client";

import type { ReactNode } from "react";

import {
  AmsAccountMenu,
  type AmsAccountMenuUrls,
  type AmsAccountUser,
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
  showBoardsLink = false,
  unreadByApp,
  actions,
  urls,
  onSignOut,
}: {
  active?: AmsNavItemLabel | null;
  user: AmsAccountUser | null;
  showBoardsLink?: boolean;
  unreadByApp?: AmsUnreadByApp;
  actions?: ReactNode;
  urls: AmsAccountMenuUrls;
  onSignOut?: () => void | Promise<void>;
}) {
  return (
    <AmsSiteNav
      active={active}
      webUrl={urls.webUrl}
      actions={actions}
      account={
        <AmsAccountMenu
          user={user}
          showBoardsLink={showBoardsLink}
          unreadByApp={unreadByApp}
          urls={urls}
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
