import { canAccessBoardsApp } from "@workspace/auth/boards-access";
import { navStateResponse } from "@workspace/auth/nav-state";
import { getOrganizationAccess } from "@workspace/auth/organization-access";

import { getNotificationInbox } from "@/app/_actions/notifications";
import { getViewer } from "@/lib/auth";

export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return navStateResponse(null);

  const [showBoardsLink, organizationAccess, inbox] = await Promise.all([
    canAccessBoardsApp(viewer),
    getOrganizationAccess(viewer),
    getNotificationInbox().catch(() => null),
  ]);

  return navStateResponse({
    user: { name: viewer.name, image: viewer.image, email: viewer.email },
    canManage: viewer.canManage,
    showBoardsLink,
    organizationAccess,
    inbox,
  });
}
