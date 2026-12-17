/* eslint-env node */
/**
 * Options for `withSentryConfig` (source maps / release upload).
 * Plain `.mjs` so `next.config.mjs` can import it without a TS loader.
 *
 * @param {NodeJS.ProcessEnv} [env]
 */
export function sentryBuildOptions(env = process.env) {
  return {
    org: env.SENTRY_ORG,
    project: env.SENTRY_PROJECT,
    authToken: env.SENTRY_AUTH_TOKEN,
    silent: !env.CI,
    widenClientFileUpload: true,
  };
}
