import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  account,
  blogStaff,
  courseStaff,
  user as userTable,
  userProfile,
} from "@workspace/db/schema";
import {
  canGrantPermission,
  type PermissionScope,
} from "@workspace/auth/permissions";

export type AccountData = Awaited<ReturnType<typeof loadAccountData>>;
export type AccountUser = NonNullable<AccountData["user"]>;

export async function loadAccountData() {
  const requestHeaders = await headers();
  const session = process.env.BETTER_AUTH_SECRET
    ? await import("@/lib/auth").then(({ auth }) =>
        auth.api.getSession({
          headers: requestHeaders,
        }),
      )
    : null;
  const [user] = session
    ? await db.select().from(userTable).where(eq(userTable.id, session.user.id))
    : [];
  const [blogPermission] = user
    ? await db.select().from(blogStaff).where(eq(blogStaff.userId, user.id))
    : [];
  const [coursePermission] = user
    ? await db.select().from(courseStaff).where(eq(courseStaff.userId, user.id))
    : [];
  const [wcaAccount] = user
    ? await db
        .select({ id: account.id })
        .from(account)
        .where(and(eq(account.userId, user.id), eq(account.providerId, "wca")))
    : [];
  const [profile] = user
    ? await db.select().from(userProfile).where(eq(userProfile.userId, user.id))
    : [];
  const [credential] = user
    ? await db
        .select({ id: account.id })
        .from(account)
        .where(
          and(
            eq(account.userId, user.id),
            eq(account.providerId, "credential"),
          ),
        )
    : [];
  const managedScopes: PermissionScope[] = user
    ? [
        ...(canGrantPermission(user.role, blogPermission?.role)
          ? ["blog" as const]
          : []),
        ...(canGrantPermission(user.role, coursePermission?.role)
          ? ["courses" as const]
          : []),
      ]
    : [];

  return {
    user,
    blogPermission,
    coursePermission,
    wcaAccount,
    profile,
    credential,
    managedScopes,
  };
}

export function getProfileLevel({
  user,
  blogPermission,
  coursePermission,
}: Pick<AccountData, "user" | "blogPermission" | "coursePermission">) {
  const isDelegate = user?.role === "delegate";
  const isEditor = user?.role === "editor";
  return isDelegate
    ? "Delegado WCA"
    : [blogPermission?.role, coursePermission?.role].includes("developer")
      ? "Desarrollador"
      : [blogPermission?.role, coursePermission?.role].includes("administrator")
        ? "Administrador"
        : isEditor || blogPermission || coursePermission
          ? "Colaborador AMS"
          : user?.wcaId
            ? "Competidor"
            : "Miembro";
}
