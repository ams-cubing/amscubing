import { afterEach, describe, expect, it, vi } from "vitest";

import { navStateResponse } from "./nav-state";
import { SESSION_HINT_COOKIE, SESSION_HINT_MAX_AGE } from "./session-hint";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("navStateResponse", () => {
  it("sets the hint and marks the response uncacheable for a session", async () => {
    vi.stubEnv("AUTH_COOKIE_DOMAIN", "");
    const response = navStateResponse({ user: { name: "A" } });

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("set-cookie")).toContain(
      `${SESSION_HINT_COOKIE}=1`,
    );
    expect(response.headers.get("set-cookie")).toContain(
      `Max-Age=${SESSION_HINT_MAX_AGE}`,
    );
    await expect(response.json()).resolves.toEqual({
      state: { user: { name: "A" } },
    });
  });

  it("clears the hint when there is no session", async () => {
    vi.stubEnv("AUTH_COOKIE_DOMAIN", "");
    const response = navStateResponse(null);

    expect(response.headers.get("set-cookie")).toContain(
      `${SESSION_HINT_COOKIE}=;`,
    );
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    await expect(response.json()).resolves.toEqual({ state: null });
  });

  it("scopes the cookie to AUTH_COOKIE_DOMAIN when set", () => {
    vi.stubEnv("AUTH_COOKIE_DOMAIN", ".amscubing.org");
    const response = navStateResponse(null);

    expect(response.headers.get("set-cookie")).toContain(
      "Domain=.amscubing.org",
    );
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });
});
