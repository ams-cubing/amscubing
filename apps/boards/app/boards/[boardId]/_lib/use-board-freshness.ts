"use client";

import * as React from "react";

export const FOCUS_THROTTLE_MS = 10_000;
export const VISIBLE_POLL_INTERVAL_MS = 60_000;

export function shouldCheckVersion(
  lastCheckedAt: number,
  now: number,
  minIntervalMs: number = FOCUS_THROTTLE_MS,
): boolean {
  return now - lastCheckedAt >= minIntervalMs;
}

export function hasVersionChanged(
  knownVersion: string,
  remoteVersion: string | null | undefined,
): boolean {
  if (!remoteVersion) return false;
  return remoteVersion !== knownVersion;
}

export function useBoardFreshness({
  boardId,
  version,
  enabled = true,
  isPaused = false,
  isDraggingRef,
  onRefresh,
}: {
  boardId: number;
  version: string;
  enabled?: boolean;
  isPaused?: boolean;
  isDraggingRef?: React.RefObject<boolean>;
  onRefresh: () => void;
}) {
  const [hasRemoteUpdates, setHasRemoteUpdates] = React.useState(false);
  const knownVersionRef = React.useRef(version);
  const isPausedRef = React.useRef(isPaused);
  const onRefreshRef = React.useRef(onRefresh);
  const lastCheckedAtRef = React.useRef(0);
  const inFlightRef = React.useRef(false);

  React.useEffect(() => {
    knownVersionRef.current = version;
    setHasRemoteUpdates(false);
  }, [version]);

  React.useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  React.useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const refreshNow = React.useCallback(() => {
    setHasRemoteUpdates(false);
    onRefreshRef.current();
  }, []);

  // When a deferred refresh was queued while a dialog was open, apply it once closed.
  React.useEffect(() => {
    if (!isPaused && hasRemoteUpdates && !isDraggingRef?.current) {
      setHasRemoteUpdates(false);
      onRefreshRef.current();
    }
  }, [isPaused, hasRemoteUpdates, isDraggingRef]);

  React.useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function checkVersion(force = false) {
      if (cancelled || inFlightRef.current) return;
      if (document.visibilityState !== "visible") return;

      const now = Date.now();
      if (!force && !shouldCheckVersion(lastCheckedAtRef.current, now)) {
        return;
      }

      lastCheckedAtRef.current = now;
      inFlightRef.current = true;

      try {
        const response = await fetch(`/boards/${boardId}/version`, {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;

        const data = (await response.json()) as { version?: string };
        if (cancelled) return;

        if (hasVersionChanged(knownVersionRef.current, data.version)) {
          if (isPausedRef.current || isDraggingRef?.current) {
            setHasRemoteUpdates(true);
          } else {
            onRefreshRef.current();
          }
        }
      } catch {
        // Ignore transient network errors; next focus/interval will retry.
      } finally {
        inFlightRef.current = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void checkVersion(false);
      }
    }

    function handleFocus() {
      void checkVersion(false);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkVersion(true);
      }
    }, VISIBLE_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(intervalId);
    };
  }, [boardId, enabled, isDraggingRef]);

  return { hasRemoteUpdates, refreshNow };
}
