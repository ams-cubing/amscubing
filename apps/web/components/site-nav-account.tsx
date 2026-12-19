"use client";

import { useGatedNavState } from "@workspace/auth/gated-session";
import {
  AmsAccountMenu,
  type AmsAccountUser,
} from "@workspace/ui/components/ams-account-menu";
import type { AmsNavState } from "@workspace/ui/components/ams-gated-app-nav";

import { authClient } from "@/lib/auth-client";
import { COURSES_URL } from "@/lib/content";

const NAV_STATE_ENDPOINT = "/api/nav-state";

export function SiteNavAccount({
  webUrl,
  calendarUrl,
  boardsUrl,
  blogUrl,
  signInHref,
}: {
  webUrl: string;
  calendarUrl: string;
  boardsUrl: string;
  blogUrl: string;
  signInHref: string;
}) {
  const { state, isPending } =
    useGatedNavState<AmsNavState>(NAV_STATE_ENDPOINT);
  const user: AmsAccountUser | null = state?.user ?? null;

  return (
    <AmsAccountMenu
      user={user}
      isPending={isPending}
      showBoardsLink={state?.showBoardsLink ?? false}
      organizationAccess={state?.organizationAccess}
      unreadByApp={state?.inbox?.unreadByApp}
      urls={{
        webUrl,
        calendarUrl,
        boardsUrl,
        blogUrl,
        coursesUrl: COURSES_URL,
        signInHref,
      }}
      onSignOut={async () => {
        await authClient.signOut({
          fetchOptions: {
            onSuccess: () => {
              window.location.href = `${webUrl}/cuenta`;
            },
          },
        });
      }}
    />
  );
}
