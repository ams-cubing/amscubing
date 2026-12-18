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
    });
  });

  it("gives regular users no tools", () => {
    expect(resolveOrganizationAccess({ role: "user" })).toEqual({
      isDelegate: false,
      canManageAssociation: false,
    });
  });

  it("does not open the panel to blog editors or course instructors", () => {
    expect(
      resolveOrganizationAccess({
        role: "user",
        blogRole: "editor",
        courseRole: "instructor",
      }).canManageAssociation,
    ).toBe(false);
  });

  it("opens the panel to permission managers", () => {
    expect(
      resolveOrganizationAccess({ role: "user", blogRole: "administrator" }),
    ).toEqual({ isDelegate: false, canManageAssociation: true });
    expect(
      resolveOrganizationAccess({ role: "user", courseRole: "developer" })
        .canManageAssociation,
    ).toBe(true);
  });

  it("does not treat editor-role users as panel managers", () => {
    expect(
      resolveOrganizationAccess({ role: "editor" }).canManageAssociation,
    ).toBe(false);
  });
});

describe("getOrganizationAccess", () => {
  it("returns no access for anonymous users", async () => {
    await expect(getOrganizationAccess(null)).resolves.toEqual({
      isDelegate: false,
      canManageAssociation: false,
    });
  });
});
