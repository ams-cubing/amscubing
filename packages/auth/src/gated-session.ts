"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { hasSessionHint } from "./session-hint";

const noopSubscribe = () => () => {};

/** `null` until hydrated, then whether the sign-in hint cookie is present. */
export function useSessionHint(): boolean | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => hasSessionHint(document.cookie),
    () => null,
  );
}

// One request per endpoint per page load, shared by every nav component.
const inFlight = new Map<string, Promise<unknown>>();

function loadNavState<T>(endpoint: string): Promise<T | null> {
  let pending = inFlight.get(endpoint);
  if (!pending) {
    pending = fetch(endpoint, { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`nav-state ${response.status}`);
        const body = (await response.json()) as { state: T | null };
        return body.state;
      })
      .catch((error: unknown) => {
        inFlight.delete(endpoint);
        throw error;
      });
    inFlight.set(endpoint, pending);
  }
  return pending as Promise<T | null>;
}

/**
 * Signed-in nav data from `endpoint`. Anonymous visitors (no hint cookie)
 * get `isPending: false` and no request at all.
 */
export function useGatedNavState<T>(endpoint: string): {
  state: T | null;
  isPending: boolean;
} {
  const hint = useSessionHint();
  const [loaded, setLoaded] = useState<{ value: T | null; settled: boolean }>({
    value: null,
    settled: false,
  });

  useEffect(() => {
    if (hint !== true) return;
    let cancelled = false;
    loadNavState<T>(endpoint)
      .catch(() => null)
      .then((value) => {
        if (!cancelled) setLoaded({ value, settled: true });
      });
    return () => {
      cancelled = true;
    };
  }, [hint, endpoint]);

  if (hint === null) return { state: null, isPending: true };
  if (hint === false) return { state: null, isPending: false };
  return { state: loaded.value, isPending: !loaded.settled };
}
