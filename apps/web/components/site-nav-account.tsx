"use client";

import {
  AmsAccountMenu,
  type AmsAccountUser,
  type AmsOrganizationAccess,
} from "@workspace/ui/components/ams-account-menu";

import { authClient } from "@/lib/auth-client";
import { COURSES_URL } from "@/lib/content";

export function SiteNavAccount({
  showBoardsLink = false,
  initialUser,
  organizationAccess,
  unreadByApp,
  webUrl,
  calendarUrl,
  boardsUrl,
  blogUrl,
  signInHref,
}: {
  showBoardsLink?: boolean;
  initialUser?: AmsAccountUser | null;
  organizationAccess?: AmsOrganizationAccess;
  unreadByApp?: Partial<{
    boards: number;
    calendar: number;
    blog: number;
    courses: number;
    web: number;
  }>;
  webUrl: string;
  calendarUrl: string;
  boardsUrl: string;
  blogUrl: string;
  signInHref: string;
}) {
  const { data: session, isPending } = authClient.useSession();
  const sessionUser = session?.user;
  const user: AmsAccountUser | null | undefined = sessionUser
    ? {
        name: sessionUser.name,
        image: sessionUser.image,
        email: sessionUser.email,
      }
    : isPending
      ? initialUser
      : null;

  return (
    <AmsAccountMenu
      user={user}
      isPending={isPending && !initialUser}
      showBoardsLink={showBoardsLink}
      organizationAccess={organizationAccess}
      unreadByApp={unreadByApp}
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
