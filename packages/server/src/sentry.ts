/** Shared Sentry init options for AMS Next.js apps. */

export type SharedSentryOptions = {
  dsn: string | undefined;
  enabled: boolean;
  environment: string;
  tracesSampleRate: number;
};

export function sharedSentryOptions(
  env: NodeJS.ProcessEnv = process.env,
): SharedSentryOptions {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined;
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: env.VERCEL_ENV ?? env.NODE_ENV ?? "development",
    tracesSampleRate: env.NODE_ENV === "development" ? 1.0 : 0.1,
  };
}

/** Session Replay: only capture sessions that hit an error. */
export function sharedClientReplayOptions() {
  return {
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
  } as const;
}
