import { headers } from "next/headers";
import { Suspense } from "react";
import type { AmsOrganizationAccess } from "@workspace/ui/components/ams-account-menu";
import {
  AmsSiteNav,
  type AmsNavItemLabel,
} from "@workspace/ui/components/ams-site-nav";
import { canAccessBoardsApp } from "@workspace/auth/boards-access";
import { getOrganizationAccess } from "@workspace/auth/organization-access";
import { getBlogUrl } from "@workspace/auth/urls";
import { toSessionUser, type RawSessionUser } from "@workspace/auth/types";

import { HeaderNotifications } from "@/components/header-notifications";
import { SiteNavAccount } from "@/components/site-nav-account";
import { getNotificationInbox } from "@/app/_actions/notifications";
import {
  getBoardsUrl,
  getCalendarUrl,
  getCrossAppSignInUrl,
  getWebUrl,
} from "@/lib/urls";

export function SiteNav({ active = "Inicio" }: { active?: AmsNavItemLabel }) {
  const webUrl = getWebUrl();
  const calendarUrl = getCalendarUrl();
  const boardsUrl = getBoardsUrl();
  const blogUrl = getBlogUrl();
  const signInHref = getCrossAppSignInUrl(webUrl);

  return (
    <>
      <a
        href="#contenido-principal"
        className="absolute left-4 top-4 z-100 -translate-y-[200%] rounded-md bg-ams-navy px-4 py-2 text-sm font-semibold text-white opacity-0 shadow-lg transition focus:translate-y-0 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-white"
      >
        Saltar al contenido
      </a>
      <AmsSiteNav
        active={active}
        webUrl={webUrl}
        actions={
          <Suspense fallback={null}>
            <HeaderNotifications />
          </Suspense>
        }
        account={
          <Suspense
            fallback={
              <SiteNavAccount
                webUrl={webUrl}
                calendarUrl={calendarUrl}
                boardsUrl={boardsUrl}
                blogUrl={blogUrl}
                signInHref={signInHref}
              />
            }
          >
            <SiteNavAccountFromSession
              webUrl={webUrl}
              calendarUrl={calendarUrl}
              boardsUrl={boardsUrl}
              blogUrl={blogUrl}
              signInHref={signInHref}
            />
          </Suspense>
        }
      />
      <span id="contenido-principal" tabIndex={-1} className="sr-only" />
    </>
  );
}

async function SiteNavAccountFromSession({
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
  let showBoardsLink = false;
  let organizationAccess: AmsOrganizationAccess | undefined;
  let initialUser: {
    name: string;
    image?: string | null;
    email?: string | null;
  } | null = null;
  let unreadByApp:
    | Partial<{
        boards: number;
        calendar: number;
        blog: number;
        courses: number;
        web: number;
      }>
    | undefined;

  if (process.env.BETTER_AUTH_SECRET) {
    try {
      const { auth } = await import("@/lib/auth");
      const session = await auth.api.getSession({
        headers: await headers(),
      });
      if (session?.user) {
        const user = toSessionUser(session.user as RawSessionUser);
        const [boardsLink, access, inbox] = await Promise.all([
          canAccessBoardsApp(user),
          getOrganizationAccess(user),
          getNotificationInbox().catch(() => null),
        ]);
        showBoardsLink = boardsLink;
        organizationAccess = access;
        initialUser = {
          name: user.name,
          image: user.image,
          email: user.email,
        };
        unreadByApp = inbox?.unreadByApp;
      }
    } catch {
      // Auth unavailable in local/static fallbacks.
    }
  }

  return (
    <SiteNavAccount
      showBoardsLink={showBoardsLink}
      initialUser={initialUser}
      organizationAccess={organizationAccess}
      unreadByApp={unreadByApp}
      webUrl={webUrl}
      calendarUrl={calendarUrl}
      boardsUrl={boardsUrl}
      blogUrl={blogUrl}
      signInHref={signInHref}
    />
  );
}
