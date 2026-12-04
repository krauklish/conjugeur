// When to sync: at page load, when the tab is hidden (the usual end of a
// session on a phone), when the network comes back, and a while after the
// state last changed. Overlapping runs are prevented in core/sync.js.

// Long enough that a practice session is one upload per pause, not one per
// answer: the backend's free tier counts writes per day.
const DEBOUNCE_MS = 15000;
// A request that hangs must not block later syncs for ever.
const TIMEOUT_MS = 20000;

// AbortController rather than AbortSignal.timeout(), which older browsers
// lack: without any timeout there, one hung request would never settle and
// every later trigger would wait behind it.
export async function timedFetch(url, init) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Returns `touch`, to be called whenever the saved state changed (an answer,
// a settings toggle, a clear): it schedules one debounced sync.
export function startSyncTriggers(sync) {
  if (!sync.available) return () => {};
  let timer = null;
  const run = () => {
    clearTimeout(timer);
    timer = null;
    if (sync.key()) sync.run();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) run(); });
  window.addEventListener('online', run);
  run();
  return function touch() {
    if (!sync.key()) return;
    clearTimeout(timer);
    timer = setTimeout(run, DEBOUNCE_MS);
  };
}
