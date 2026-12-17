import * as Sentry from "@sentry/nextjs";
import {
  sharedClientReplayOptions,
  sharedSentryOptions,
} from "@workspace/server/sentry";

Sentry.init({
  ...sharedSentryOptions(),
  ...sharedClientReplayOptions(),
  integrations: [Sentry.replayIntegration()],
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
