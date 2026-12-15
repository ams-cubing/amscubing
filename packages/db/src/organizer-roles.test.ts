import { describe, expect, it } from "vitest";

import { normalizeOrganizerRoleDescription } from "./organizer-roles";

describe("normalizeOrganizerRoleDescription", () => {
  it("returns null for blank input", () => {
    expect(normalizeOrganizerRoleDescription("")).toBeNull();
    expect(normalizeOrganizerRoleDescription("   \n  ")).toBeNull();
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeOrganizerRoleDescription("  Sede y logística  ")).toBe(
      "Sede y logística",
    );
  });

  it("keeps internal newlines", () => {
    expect(
      normalizeOrganizerRoleDescription("Sede\nInscripciones"),
    ).toBe("Sede\nInscripciones");
  });

  it("rejects text longer than the max", () => {
    expect(() =>
      normalizeOrganizerRoleDescription("x".repeat(1001)),
    ).toThrow(/1000/);
  });
});
