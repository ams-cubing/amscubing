import { describe, expect, it } from "vitest";

import {
  APPROVED_LIST_TITLE,
  HACIENDO_LIST_TITLE,
  HECHO_LIST_TITLE,
  POR_HACER_LIST_TITLE,
} from "./board-card-move";
import { isListTitle } from "./board-readiness-labels";

describe("board-card-move list titles", () => {
  it("exports AMS template list titles", () => {
    expect(POR_HACER_LIST_TITLE).toBe("Por Hacer");
    expect(HACIENDO_LIST_TITLE).toBe("Haciendo");
    expect(HECHO_LIST_TITLE).toBe("Hecho");
    expect(APPROVED_LIST_TITLE).toBe("Aprobado");
  });

  it("matches list titles case-insensitively", () => {
    expect(isListTitle("  hecho ", HECHO_LIST_TITLE)).toBe(true);
    expect(isListTitle("HACIENDO", HACIENDO_LIST_TITLE)).toBe(true);
  });
});
