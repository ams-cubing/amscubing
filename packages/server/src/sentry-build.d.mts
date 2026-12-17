export function sentryBuildOptions(env?: NodeJS.ProcessEnv): {
  org: string | undefined;
  project: string | undefined;
  authToken: string | undefined;
  silent: boolean;
  widenClientFileUpload: boolean;
};
