import * as Sentry from "@sentry/nextjs";
import { sharedSentryOptions } from "@workspace/server/sentry";

Sentry.init(sharedSentryOptions());
