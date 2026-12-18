import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import { blogStaff, courseStaff } from "@workspace/db/schema";

import { canGrantPermission } from "./permissions";

export type OrganizationAccess = {
  isDelegate: boolean;
  /** Delegates, or users who can grant blog/courses permissions (`/admin`). */
  canManageAssociation: boolean;
  canManageBlog: boolean;
  canManageCourses: boolean;
};

export type OrganizationAccessInput = {
  role: string;
  blogRole?: string | null;
  courseRole?: string | null;
};

const BLOG_MANAGER_ROLES = ["administrator", "developer", "editor"];
const COURSE_MANAGER_ROLES = ["administrator", "developer", "instructor"];

const NO_ACCESS: OrganizationAccess = {
  isDelegate: false,
  canManageAssociation: false,
  canManageBlog: false,
  canManageCourses: false,
};

const FULL_ACCESS: OrganizationAccess = {
  isDelegate: true,
  canManageAssociation: true,
  canManageBlog: true,
  canManageCourses: true,
};

/** Pure mapping from a user's global role and scoped staff roles to tool access. */
export function resolveOrganizationAccess({
  role,
  blogRole,
  courseRole,
}: OrganizationAccessInput): OrganizationAccess {
  if (role === "delegate") return FULL_ACCESS;

  return {
    isDelegate: false,
    canManageAssociation:
      canGrantPermission(role, blogRole) ||
      canGrantPermission(role, courseRole),
    canManageBlog: BLOG_MANAGER_ROLES.includes(blogRole ?? ""),
    canManageCourses: COURSE_MANAGER_ROLES.includes(courseRole ?? ""),
  };
}

/**
 * Which AMS organization tools a user can open. Delegates resolve without
 * touching the database; everyone else costs two indexed lookups by user id.
 */
export async function getOrganizationAccess(
  user: { id: string; role: string } | null | undefined,
): Promise<OrganizationAccess> {
  if (!user) return NO_ACCESS;
  if (user.role === "delegate") return FULL_ACCESS;

  const [[blog], [course]] = await Promise.all([
    db
      .select({ role: blogStaff.role })
      .from(blogStaff)
      .where(eq(blogStaff.userId, user.id))
      .limit(1),
    db
      .select({ role: courseStaff.role })
      .from(courseStaff)
      .where(eq(courseStaff.userId, user.id))
      .limit(1),
  ]);

  return resolveOrganizationAccess({
    role: user.role,
    blogRole: blog?.role,
    courseRole: course?.role,
  });
}
