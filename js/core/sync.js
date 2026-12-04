// Cross-device sync: pull the remote document, merge it with the local state,
// store the result, push it back if the remote lacks something. No DOM and no
// globals: fetch, the store, the per-device settings and the clock come in.
//
// localStorage stays the source of truth. A sync that cannot finish (offline,
// server error) leaves the local state as it was and is reported as a status;
// the next trigger simply tries again. Nothing here throws into the caller.
//
// Protocol: see sync/handler.js.

import { merge } from './state.js';

// ----- Sync key: 128 random bits, 32 hex digits. The only credential. -----

export function generateKey(random = (bytes) => globalThis.crypto.getRandomValues(bytes)) {
  const bytes = random(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Accepts what a person types or pastes: any case, spaces or dashes between
// groups. Returns the canonical key, or null.
export function parseKey(text) {
  const k = String(text ?? '').replace(/[\s-]/g, '').toLowerCase();
  return /^[0-9a-f]{32}$/.test(k) ? k : null;
}

// For reading aloud or retyping: groups of four.
export const formatKey = (key) => key.match(/.{4}/g).join(' ');

// ----- Per-device settings: the key and the time of the last sync. -----
// Kept under their own storage key, outside the merged state: they must never
// be uploaded inside the document, nor overwritten by store.replaceState().
// Like the store, never throws; falls back to memory.

const SETTINGS_KEY = 'conjugeur.sync';

export function createSyncSettings(storage = globalThis.localStorage) {
  let cache = null;
  function read() {
    if (cache) return cache;
    let raw = null;
    try { raw = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null'); } catch { raw = null; }
    cache = {
      key: parseKey(raw?.key),
      at: Number.isFinite(raw?.at) && raw.at > 0 ? raw.at : 0,
    };
    return cache;
  }
  function write() {
    try {
      if (cache.key) storage?.setItem(SETTINGS_KEY, JSON.stringify(cache));
      else storage?.removeItem(SETTINGS_KEY);
    } catch { /* quota / blocked: keep the in-memory copy */ }
  }
  return {
    key: () => read().key,
    syncedAt: () => read().at,
    // A new key starts with no sync history.
    setKey(key) { cache = { key: parseKey(key), at: 0 }; write(); },
    setSyncedAt(at) { read().at = at; write(); },
    clear() { cache = { key: null, at: 0 }; write(); },
  };
}

// ----- The sync itself -----

// Key order must not matter when comparing two states: merge() fills in `last`
// on an entry, which lands at a different position than in a stored one.
function canon(value) {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canon(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isRemote = (r) => isObj(r) && Number.isSafeInteger(r.version) && r.version >= 0
  && (r.doc === null || isObj(r.doc));

const RETRIES = 3;

// Status states:
//   'disabled'  no backend URL configured (the feature is hidden)
//   'off'       no key on this device
//   'idle'      has a key, nothing attempted yet in this session
//   'syncing'
//   'ok'        last run finished; `at` is when
//   'offline'   the network could not be reached: skipped, try later
//   'error'     the server answered something unusable
//   'conflict'  other devices kept writing during every retry: try later
//
// options:
//   url            backend base URL ('' disables everything)
//   fetch          (url, init) -> Promise<Response>
//   store          createStore() result (loadState / replaceState)
//   settings       createSyncSettings() result
//   now            () -> ms
//   isOnline       () -> boolean; false skips the run without a request
//   onLocalChange  called synchronously right after the local state was
//                  replaced, so holders of in-memory copies can reload them
//                  before anything else runs
//   normalize      state -> state, applied to every merge result before it is
//                  stored or uploaded. The app passes the move of statistics
//                  from verb keys to pattern keys (core/rekey.js): merge()
//                  treats keys as opaque, so the verb keys an old-version
//                  device uploads would otherwise survive in the document and
//                  come back at every sync. Must be pure and idempotent; the
//                  local state is expected to be normalised already.
export function createSync({
  url, fetch, store, settings,
  now = Date.now, isOnline = () => true, onLocalChange = () => {}, normalize = (state) => state,
}) {
  const base = String(url ?? '').replace(/\/+$/, '');
  const available = base !== '';
  const listeners = new Set();
  let state = !available ? 'disabled' : settings.key() ? 'idle' : 'off';
  let running = null; // promise of the run in flight
  let again = false; // a trigger arrived during that run

  const status = () => ({ state, at: available ? settings.syncedAt() : 0 });
  function set(next) {
    state = next;
    for (const fn of listeners) { try { fn(status()); } catch { /* a listener's problem */ } }
  }

  async function request(key, init) {
    const res = await fetch(`${base}/s/${key}`, init);
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { status: res.status, body };
  }

  async function pull(key) {
    const res = await request(key, { method: 'GET', cache: 'no-store' });
    if (res.status !== 200 || !isRemote(res.body)) throw new Error('bad response');
    return res.body;
  }

  // One pull-merge-push cycle. Returns the final state name.
  async function cycle(key) {
    let remote = await pull(key);
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      // Disconnected or re-paired while a request was in flight: this run's
      // remote copy belongs to another key and must not touch local state.
      if (settings.key() !== key) return null;
      // No await between reading the local state and replacing it, so an
      // answer recorded during a request is never lost: it is read here.
      const local = store.loadState();
      const merged = normalize(merge(local, remote.doc ?? {}));
      if (canon(merged) !== canon(normalize(merge(local, local)))) {
        store.replaceState(merged);
        onLocalChange();
      }
      if (remote.doc && canon(merged) === canon(remote.doc)) return 'ok';
      const res = await request(key, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        // The document is the merged state and nothing else: no key, no
        // device settings.
        body: JSON.stringify({ version: remote.version, doc: merged }),
      });
      if (res.status === 200) return 'ok';
      if (res.status !== 409) throw new Error('bad response');
      // Another device wrote first. The conflict answer carries its copy;
      // merge that and try again.
      remote = isRemote(res.body) ? res.body : await pull(key);
    }
    return 'conflict';
  }

  async function runOnce() {
    const key = settings.key();
    if (!available || !key) return status();
    if (!isOnline()) { set('offline'); return status(); }
    set('syncing');
    let outcome;
    try {
      outcome = await cycle(key);
    } catch (e) {
      // fetch() rejects with a TypeError when the network is unreachable (and
      // on a timeout abort); everything else is the server misbehaving.
      outcome = e instanceof TypeError || e?.name === 'AbortError' || e?.name === 'TimeoutError'
        ? 'offline' : 'error';
    }
    if (settings.key() !== key) outcome = null;
    if (outcome === 'ok') settings.setSyncedAt(now());
    set(outcome ?? (settings.key() ? 'idle' : 'off'));
    return status();
  }

  // Never two runs at once. A trigger that arrives during a run is not
  // dropped: one more run follows, since the state may have changed after the
  // running one read it.
  function run() {
    if (running) { again = true; return running; }
    running = (async () => {
      let result;
      try {
        do { again = false; result = await runOnce(); } while (again);
      } catch {
        result = status(); // unreachable by design; run() must not reject
      } finally {
        running = null;
        again = false;
      }
      return result;
    })();
    return running;
  }

  return {
    available,
    status,
    key: () => (available ? settings.key() : null),
    // fn(status) on every status change; returns the unsubscribe function.
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    run,
    // Starts syncing this device under a fresh key. Returns the key.
    enable() {
      if (!available) return null;
      const key = generateKey();
      settings.setKey(key);
      set('idle');
      return key;
    },
    // Attaches this device to an existing key. The next run merges local
    // progress with whatever that key holds; nothing is overwritten.
    join(text) {
      const key = available ? parseKey(text) : null;
      if (!key) return false;
      if (key !== settings.key()) { settings.setKey(key); set('idle'); }
      return true;
    },
    // This device stops syncing. Local progress and the remote document stay.
    disconnect() {
      settings.clear();
      if (available) set('off');
    },
  };
}
