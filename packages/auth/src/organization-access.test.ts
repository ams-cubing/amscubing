import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: { select: vi.fn() } }));
vi.mock("@workspace/db/schema", () => ({
  blogStaff: { userId: "user_id", role: "role" },
  courseStaff: { userId: "user_id", role: "role" },
}));

import {
  getOrganizationAccess,
  resolveOrganizationAccess,
} from "./organization-access";

describe("resolveOrganizationAccess", () => {
  it("gives delegates every tool", () => {
    expect(resolveOrganizationAccess({ role: "delegate" })).toEqual({
      isDelegate: true,
      canManageAssociation: true,
      canManageBlog: true,
      canManageCourses: true,
    });
  });

  it("gives regular users no tools", () => {
    expect(resolveOrganizationAccess({ role: "user" })).toEqual({
      isDelegate: false,
      canManageAssociation: false,
      canManageBlog: false,
      canManageCourses: false,
    });
  });

  it("gives blog editors only the blog tool", () => {
    expect(
      resolveOrganizationAccess({ role: "user", blogRole: "editor" }),
    ).toEqual({
      isDelegate: false,
      canManageAssociation: false,
      canManageBlog: true,
      canManageCourses: false,
    });
  });

  it("gives course instructors only the courses tool", () => {
    expect(
      resolveOrganizationAccess({ role: "user", courseRole: "instructor" }),
    ).toEqual({
      isDelegate: false,
      canManageAssociation: false,
      canManageBlog: false,
      canManageCourses: true,
    });
  });

  it("gives permission managers the association tool", () => {
    expect(
      resolveOrganizationAccess({ role: "user", blogRole: "administrator" }),
    ).toEqual({
      isDelegate: false,
      canManageAssociation: true,
      canManageBlog: true,
      canManageCourses: false,
    });
  });

  it("does not treat editor-role users as association managers", () => {
    expect(
      resolveOrganizationAccess({ role: "editor" }).canManageAssociation,
    ).toBe(false);
  });
});

describe("getOrganizationAccess", () => {
  it("returns no access for anonymous users", async () => {
    await expect(getOrganizationAccess(null)).resolves.toMatchObject({
      canManageBlog: false,
      canManageCourses: false,
      canManageAssociation: false,
    });
  });
});
