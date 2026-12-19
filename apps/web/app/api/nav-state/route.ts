import { headers } from "next/headers";
import { canAccessBoardsApp } from "@workspace/auth/boards-access";
import { navStateResponse } from "@workspace/auth/nav-state";
import { getOrganizationAccess } from "@workspace/auth/organization-access";
import { toSessionUser, type RawSessionUser } from "@workspace/auth/types";

import { getNotificationInbox } from "@/app/_actions/notifications";

export async function GET() {
  if (!process.env.BETTER_AUTH_SECRET) return navStateResponse(null);

  const { auth } = await import("@/lib/auth");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return navStateResponse(null);

  const user = toSessionUser(session.user as RawSessionUser);
  const [showBoardsLink, organizationAccess, inbox] = await Promise.all([
    canAccessBoardsApp(user),
    getOrganizationAccess(user),
    getNotificationInbox().catch(() => null),
  ]);

  return navStateResponse({
    user: { name: user.name, image: user.image, email: user.email },
    showBoardsLink,
    organizationAccess,
    inbox,
  });
}
