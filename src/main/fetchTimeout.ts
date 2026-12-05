// Every download in main goes through this: a request that stalls (Wi-Fi drop mid-body, captive portal) is aborted after
// `ms`, so its promise fails instead of hanging. A hung promise used to stay in the disk cache's in-flight map and in once(),
// leaving card values, augments or game files unanswered until a restart even with a good copy on disk (review 2026-12-05).
// A signal the caller passes (Gemini, aramKit) still works: whichever fires first aborts.

export const FETCH_TIMEOUT_MS = 120_000;

export function withTimeout(fetchImpl: typeof fetch, ms = FETCH_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const timeout = AbortSignal.timeout(ms);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetchImpl(input, { ...init, signal });
  };
}
