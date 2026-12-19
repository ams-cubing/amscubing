import { headers } from "next/headers";
import { navStateResponse } from "@workspace/auth/nav-state";
import { getOrganizationAccess } from "@workspace/auth/organization-access";
import { toSessionUser, type RawSessionUser } from "@workspace/auth/types";

import { getNotificationInbox } from "@/app/_actions/notifications";
import { auth } from "@/lib/auth";
import { canSeeBoardsNav } from "@/lib/boards";
import { getDelegatePanelBadges } from "@/lib/delegate-panel-badges";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return navStateResponse(null);

  const user = toSessionUser(session.user as RawSessionUser);
  const isDelegate = user.role === "delegate";

  const [showBoardsLink, organizationAccess, inbox, delegateBadgeCount] =
    await Promise.all([
      canSeeBoardsNav(user),
      getOrganizationAccess(user),
      getNotificationInbox().catch(() => null),
      isDelegate && user.wcaId
        ? getDelegatePanelBadges(user.wcaId).then((badges) => badges.total)
        : Promise.resolve(0),
    ]);

  return navStateResponse({
    user: { name: user.name, image: user.image, email: user.email },
    showBoardsLink,
    organizationAccess,
    inbox,
    isDelegate,
    delegateBadgeCount,
  });
}
