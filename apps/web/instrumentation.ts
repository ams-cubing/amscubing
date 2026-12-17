import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");

    if (process.env.NEXT_PHASE === "phase-production-build") return;

    await import("@workspace/db/env");
    const {
      assertEnv,
      mergeEnvSpecs,
      coreEnv,
      emailEnv,
      metaEnv,
      wcaOAuthEnv,
      externalSideEffectsEnv,
      uploadthingEnv,
      sentryEnv,
    } = await import("@workspace/server/env");
    assertEnv(
      "web",
      mergeEnvSpecs(
        coreEnv,
        wcaOAuthEnv,
        emailEnv,
        metaEnv,
        externalSideEffectsEnv,
        uploadthingEnv,
        sentryEnv,
      ),
    );
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
