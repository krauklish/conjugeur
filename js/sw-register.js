// Service worker registration and automatic updates.
//
// Development guard: on localhost / 127.0.0.1 the worker is NOT registered
// unless the URL has ?sw=1. The worker serves cache-first, so while
// developing it would keep handing back stale files.
//
// Updates apply on their own, but never in the middle of an exercise: a new
// version is activated and the page reloaded as soon as the tab is hidden
// (or immediately when the page has only just loaded). The app is also
// re-checked for a new version whenever the tab becomes visible again.

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (local && new URLSearchParams(location.search).get('sw') !== '1') return;

  window.addEventListener('load', async () => {
    let reg;
    try { reg = await navigator.serviceWorker.register('./sw.js'); } catch { return; }

    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only reload for an update we requested, not for a first install claiming the page.
      if (!requested || reloading) return;
      reloading = true;
      location.reload();
    });

    let pending = null;
    let requested = false;
    const activate = () => {
      if (!pending) return;
      requested = true;
      pending.postMessage({ type: 'SKIP_WAITING' });
    };
    const offer = (worker) => {
      pending = worker;
      // Fresh page load: nothing to lose yet, so update right away.
      if (document.hidden || performance.now() < 5000) activate();
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) activate();
      else reg.update().catch(() => {});
    });

    // A worker already waiting at page load.
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);

    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        // With no controller this is the first install, not an update.
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
  });
}
