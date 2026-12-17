import { describe, expect, it } from "vitest";

import {
  FOCUS_THROTTLE_MS,
  hasVersionChanged,
  shouldCheckVersion,
} from "./use-board-freshness";

describe("use-board-freshness helpers", () => {
  it("throttles repeated focus checks within the minimum interval", () => {
    const start = 1_000_000;
    expect(shouldCheckVersion(0, start)).toBe(true);
    expect(shouldCheckVersion(start, start + FOCUS_THROTTLE_MS - 1)).toBe(
      false,
    );
    expect(shouldCheckVersion(start, start + FOCUS_THROTTLE_MS)).toBe(true);
  });

  it("detects version changes only when a different non-empty version arrives", () => {
    const v1 = "2026-12-17T22:00:00.000Z";
    const v2 = "2026-12-17T22:01:00.000Z";

    expect(hasVersionChanged(v1, v1)).toBe(false);
    expect(hasVersionChanged(v1, v2)).toBe(true);
    expect(hasVersionChanged(v1, null)).toBe(false);
    expect(hasVersionChanged(v1, undefined)).toBe(false);
    expect(hasVersionChanged(v1, "")).toBe(false);
  });
});
