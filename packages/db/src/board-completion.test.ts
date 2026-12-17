import { describe, expect, it } from "vitest";

import { shouldBoardBeCompleted } from "./board-completion";

describe("shouldBoardBeCompleted", () => {
  it("returns false when there are no workflow cards", () => {
    expect(shouldBoardBeCompleted([])).toBe(false);
    expect(
      shouldBoardBeCompleted([{ listTitle: "Recursos" }]),
    ).toBe(false);
  });

  it("returns true when every non-Recursos card is in Aprobado", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "Aprobado" },
        { listTitle: "Aprobado" },
        { listTitle: "Recursos" },
      ]),
    ).toBe(true);
  });

  it("returns false when any workflow card is not in Aprobado", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "Aprobado" },
        { listTitle: "Hecho" },
        { listTitle: "Recursos" },
      ]),
    ).toBe(false);
  });

  it("matches list titles case-insensitively", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "  aprobado " },
        { listTitle: "APROBADO" },
      ]),
    ).toBe(true);
  });
});
