import { Suspense } from "react";

import { canAccessBoardsApp } from "@workspace/auth/boards-access";
import { todayInMexico } from "@workspace/db/equipment";
import { countUnreadNotificationsByBoard } from "@workspace/db/notifications";

import {
  listAccessibleBoards,
  listArchivedBoards,
  listTemplates,
} from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";

import { BoardsAccessDenied } from "./_components/boards-access-denied";
import { BoardsHome } from "./_components/boards-home";

export default async function BoardsHomePage() {
  const session = await requireSessionOrUnauthorized();
  const user = session.user;

  const isDelegate = user.role === "delegate";

  const [canAccessApp, boards, templates, archived, unreadByBoard] =
    await Promise.all([
      canAccessBoardsApp(user),
      listAccessibleBoards(user),
      isDelegate ? listTemplates(user) : Promise.resolve([]),
      listArchivedBoards(user),
      countUnreadNotificationsByBoard(user.id),
    ]);

  if (!canAccessApp && boards.length === 0 && archived.length === 0) {
    return <BoardsAccessDenied />;
  }

  return (
    <Suspense fallback={null}>
      <BoardsHome
        boards={boards}
        templates={templates}
        archived={archived}
        unreadByBoard={unreadByBoard}
        isDelegate={isDelegate}
        today={todayInMexico()}
      />
    </Suspense>
  );
}
