import { describe, expect, it } from "vitest";

import { sentryBuildOptions } from "./sentry-build.mjs";
import { sharedClientReplayOptions, sharedSentryOptions } from "./sentry";

describe("sharedSentryOptions", () => {
  it("disables the SDK when DSN is missing", () => {
    expect(sharedSentryOptions({})).toMatchObject({
      dsn: undefined,
      enabled: false,
    });
  });

  it("enables when DSN is set and picks Vercel environment", () => {
    expect(
      sharedSentryOptions({
        NEXT_PUBLIC_SENTRY_DSN: " https://example@o1.ingest.sentry.io/1 ",
        VERCEL_ENV: "preview",
        NODE_ENV: "production",
      }),
    ).toEqual({
      dsn: "https://example@o1.ingest.sentry.io/1",
      enabled: true,
      environment: "preview",
      tracesSampleRate: 0.1,
    });
  });

  it("samples all traces in development", () => {
    expect(
      sharedSentryOptions({
        NEXT_PUBLIC_SENTRY_DSN: "https://example@o1.ingest.sentry.io/1",
        NODE_ENV: "development",
      }).tracesSampleRate,
    ).toBe(1);
  });
});

describe("sharedClientReplayOptions", () => {
  it("only records replays on error", () => {
    expect(sharedClientReplayOptions()).toEqual({
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 1,
    });
  });
});

describe("sentryBuildOptions", () => {
  it("reads org, project and auth token from env", () => {
    expect(
      sentryBuildOptions({
        SENTRY_ORG: "ams",
        SENTRY_PROJECT: "web",
        SENTRY_AUTH_TOKEN: "token",
        CI: "1",
      }),
    ).toEqual({
      org: "ams",
      project: "web",
      authToken: "token",
      silent: false,
      widenClientFileUpload: true,
    });
  });
});
