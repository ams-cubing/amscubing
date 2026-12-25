import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");

    if (process.env.NEXT_PHASE === "phase-production-build") return;

    await import("@workspace/db/env");
    const { assertEnv, mergeEnvSpecs, coreEnv, uploadthingEnv, sentryEnv } =
      await import("@workspace/server/env");
    assertEnv("courses", mergeEnvSpecs(coreEnv, uploadthingEnv, sentryEnv));
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
