import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/core/store.js';
import { merge } from '../js/core/state.js';
import {
  createSync, createSyncSettings, generateKey, parseKey, formatKey,
} from '../js/core/sync.js';
import { rekeyState } from '../js/core/rekey.js';
import { createHandler } from '../sync/handler.js';
import { fakeKV } from './helpers/fake-kv.js';

const URL_ = 'https://sync.example';
const KEY = '0123456789abcdef0123456789abcdef';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    raw: m,
  };
}

// The real Worker handler over an in-memory KV, reached through a fetch-shaped
// function that also records every request.
function backend() {
  const kv = fakeKV();
  const handle = createHandler({ kv });
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body });
    return handle(new Request(url, { ...init, headers: { ...init.headers, origin: 'https://krauklish.github.io' } }));
  };
  const doc = (key = KEY) => JSON.parse(kv.raw.get(key) ?? 'null');
  return { kv, fetch, calls, doc };
}

// One device: its own storage, store, settings and sync.
function device(fetch, { key = KEY, url = URL_, ...opts } = {}) {
  const storage = memStorage();
  const store = createStore(storage);
  const settings = createSyncSettings(storage);
  if (key) settings.setKey(key);
  let changes = 0;
  const sync = createSync({
    url, fetch, store, settings, now: () => 1000, onLocalChange: () => { changes += 1; }, ...opts,
  });
  return { storage, store, settings, sync, changes: () => changes };
}

const entry = (seen, right, last) => ({ seen, right, streak: right, last });
const norm = (state) => merge(state, state);

test('keys: generated, parsed, formatted', () => {
  const k = generateKey();
  assert.match(k, /^[0-9a-f]{32}$/);
  assert.notEqual(k, generateKey());
  assert.equal(generateKey((b) => b.fill(0xab)), 'ab'.repeat(16));
  assert.equal(parseKey(` ${formatKey(KEY).toUpperCase()} `), KEY);
  assert.equal(parseKey('0123-4567-89ab-cdef-0123-4567-89ab-cdef'), KEY);
  for (const bad of ['', null, undefined, 'xyz', KEY.slice(1), `${KEY}0`, `${KEY.slice(0, 31)}g`]) {
    assert.equal(parseKey(bad), null);
  }
  assert.equal(formatKey(KEY), '0123 4567 89ab cdef 0123 4567 89ab cdef');
});

test('first sync with an empty remote uploads the local state', async () => {
  const b = backend();
  const d = device(b.fetch);
  d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  const before = d.store.loadState();
  const st = await d.sync.run();
  assert.deepEqual(st, { state: 'ok', at: 1000 });
  assert.deepEqual(b.doc(), { v: 1, doc: norm(before) });
  assert.deepEqual(norm(d.store.loadState()), norm(before));
  assert.equal(d.changes(), 0, 'nothing new arrived, so nothing to reload');
  assert.deepEqual(b.calls.map((c) => c.method), ['GET', 'PUT']);
});

test('a second sync with nothing new only pulls', async () => {
  const b = backend();
  const d = device(b.fetch);
  d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  await d.sync.run();
  b.calls.length = 0;
  assert.equal((await d.sync.run()).state, 'ok');
  assert.deepEqual(b.calls.map((c) => c.method), ['GET']);
  assert.equal(b.doc().v, 1);
});

test('two devices converge: each gets what the other has', async () => {
  const b = backend();
  const a = device(b.fetch);
  const c = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50), 'être|ind.pc': entry(1, 1, 10) });
  c.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70), 'être|ind.pc': entry(4, 0, 90) });
  a.store.saveSelection({ verbs: ['aller'], forms: ['ind.pc'] }, ['aller', 'être'], ['ind.pc'], 500);
  await a.sync.run();
  await c.sync.run(); // pulls a's, pushes the union
  assert.equal(c.changes(), 1);
  assert.equal(a.changes(), 0);
  await a.sync.run(); // pulls c's; nothing left to push
  assert.equal(a.changes(), 1);
  const sa = a.store.loadState();
  assert.deepEqual(norm(sa), norm(c.store.loadState()));
  assert.deepEqual(Object.keys(norm(sa).stats), ['aller|ind.pc', 'avoir|ind.pc', 'être|ind.pc']);
  assert.equal(sa.stats['être|ind.pc'].seen, 4, 'the later answer wins');
  assert.deepEqual(c.store.loadState().off.verbs, ['être'], 'selection travelled');
  assert.deepEqual(b.doc().doc, norm(sa));
  assert.equal(b.doc().v, 2);
});

test('joining a key with existing progress merges, never overwrites', async () => {
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  await a.sync.run();
  const c = device(b.fetch, { key: null });
  c.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70) });
  assert.equal(c.sync.status().state, 'off');
  assert.equal(c.sync.join('nope'), false);
  assert.equal(c.sync.join(formatKey(KEY)), true);
  await c.sync.run();
  assert.deepEqual(Object.keys(c.store.loadState().stats).sort(), ['aller|ind.pc', 'avoir|ind.pc']);
  assert.deepEqual(Object.keys(b.doc().doc.stats), ['aller|ind.pc', 'avoir|ind.pc']);
});

test('a version conflict is merged and retried', async () => {
  const b = backend();
  const a = device(b.fetch);
  const c = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  c.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70) });
  // c writes between a's GET and a's PUT.
  let raced = false;
  const racing = async (url, init = {}) => {
    if (init.method === 'PUT' && !raced) { raced = true; await c.sync.run(); }
    return b.fetch(url, init);
  };
  const a2 = createSync({ url: URL_, fetch: racing, store: a.store, settings: a.settings, now: () => 7 });
  assert.deepEqual(await a2.run(), { state: 'ok', at: 7 });
  assert.deepEqual(Object.keys(b.doc().doc.stats), ['aller|ind.pc', 'avoir|ind.pc']);
  assert.deepEqual(Object.keys(a.store.loadState().stats).sort(), ['aller|ind.pc', 'avoir|ind.pc']);
  assert.equal(b.doc().v, 2);
});

test('a conflict answer without a usable body falls back to a fresh pull', async () => {
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  let first = true;
  const fetch = async (url, init = {}) => {
    if (init.method === 'PUT' && first) { first = false; return new Response('', { status: 409 }); }
    return b.fetch(url, init);
  };
  const s = createSync({ url: URL_, fetch, store: a.store, settings: a.settings });
  assert.equal((await s.run()).state, 'ok');
  assert.equal(b.doc().v, 1);
});

test('conflicts on every attempt give up after a bounded number of retries', async () => {
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  const before = JSON.stringify(a.store.loadState());
  let puts = 0;
  const fetch = async (url, init = {}) => {
    if (init.method !== 'PUT') return b.fetch(url, init);
    puts += 1;
    return new Response(JSON.stringify({ version: puts, doc: {} }), { status: 409 });
  };
  const s = createSync({ url: URL_, fetch, store: a.store, settings: a.settings });
  const st = await s.run();
  assert.equal(st.state, 'conflict');
  assert.equal(st.at, 0);
  assert.equal(puts, 4);
  assert.equal(JSON.stringify(a.store.loadState()), before);
});

test('offline or failing requests leave the local state intact and never throw', async () => {
  const cases = {
    offline: async () => { throw new TypeError('Failed to fetch'); },
    error: async () => new Response('oops', { status: 500 }),
  };
  for (const [want, fetch] of Object.entries(cases)) {
    const d = device(fetch);
    d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
    const before = d.storage.raw.get('conjugeur.v1');
    const st = await d.sync.run();
    assert.deepEqual(st, { state: want, at: 0 });
    assert.equal(d.storage.raw.get('conjugeur.v1'), before);
    assert.equal(d.changes(), 0);
  }
  // Garbage that parses is not trusted either.
  for (const body of ['[]', '{"version":"1","doc":{}}', '{"version":1,"doc":[]}', '{"version":1}']) {
    const d = device(async () => new Response(body, { status: 200 }));
    assert.equal((await d.sync.run()).state, 'error', body);
  }
  // Pull worked, push failed: what was merged in stays (it is valid data), the
  // run is reported as failed and the next one finishes the job.
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  await a.sync.run();
  let down = true;
  const c = device(async (url, init = {}) => {
    if (init.method === 'PUT' && down) throw new TypeError('Failed to fetch');
    return b.fetch(url, init);
  });
  c.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70) });
  assert.equal((await c.sync.run()).state, 'offline');
  assert.deepEqual(Object.keys(c.store.loadState().stats).sort(), ['aller|ind.pc', 'avoir|ind.pc']);
  assert.equal(b.doc().v, 1);
  down = false;
  assert.equal((await c.sync.run()).state, 'ok');
  assert.equal(b.doc().v, 2);
});

test('known to be offline: skipped without a request', async () => {
  const b = backend();
  const d = device(b.fetch, { isOnline: () => false });
  assert.equal((await d.sync.run()).state, 'offline');
  assert.equal(b.calls.length, 0);
});

test('the key and device settings are never inside the uploaded document', async () => {
  const b = backend();
  const d = device(b.fetch);
  d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  await d.sync.run();
  const put = b.calls.find((c) => c.method === 'PUT');
  assert.ok(!put.body.includes(KEY));
  assert.deepEqual(Object.keys(JSON.parse(put.body)).sort(), ['doc', 'version']);
  assert.deepEqual(Object.keys(JSON.parse(put.body).doc).sort(), ['off', 'offAt', 'resetAt', 'stats']);
  assert.ok(!b.kv.raw.get(KEY).includes(KEY));
  // And the other way round: replacing the state leaves the settings alone.
  assert.equal(d.settings.key(), KEY);
  assert.equal(d.settings.syncedAt(), 1000);
  assert.ok(!d.storage.raw.get('conjugeur.v1').includes(KEY));
  assert.deepEqual(JSON.parse(d.storage.raw.get('conjugeur.sync')), { key: KEY, at: 1000 });
});

test('a remote document that tries to carry a key or settings cannot plant them', async () => {
  const b = backend();
  const other = 'f'.repeat(32);
  b.kv.raw.set(KEY, JSON.stringify({ v: 3, doc: { key: other, at: 5, stats: {}, 'conjugeur.sync': { key: other } } }));
  const d = device(b.fetch);
  await d.sync.run();
  assert.equal(d.settings.key(), KEY);
  assert.deepEqual(Object.keys(d.store.loadState()).sort(), ['off', 'offAt', 'resetAt', 'stats']);
});

test('disabled when the URL is empty: hidden, inert, no request', async () => {
  const b = backend();
  for (const url of ['', null]) {
    const d = device(b.fetch, { url });
    assert.equal(d.sync.available, false);
    assert.equal(d.sync.key(), null);
    assert.equal(d.sync.enable(), null);
    assert.equal(d.sync.join(KEY), false);
    assert.deepEqual(await d.sync.run(), { state: 'disabled', at: 0 });
  }
  assert.equal(b.calls.length, 0);
});

test('no key: nothing is sent', async () => {
  const b = backend();
  const d = device(b.fetch, { key: null });
  assert.deepEqual(await d.sync.run(), { state: 'off', at: 0 });
  assert.equal(b.calls.length, 0);
});

test('enable makes a key; disconnect forgets it and keeps progress', async () => {
  const b = backend();
  const d = device(b.fetch, { key: null });
  d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  const seen = [];
  d.sync.subscribe((s) => seen.push(s.state));
  const key = d.sync.enable();
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(d.sync.key(), key);
  await d.sync.run();
  assert.ok(b.kv.raw.has(key));
  d.sync.disconnect();
  assert.equal(d.sync.key(), null);
  assert.equal(d.storage.raw.has('conjugeur.sync'), false);
  assert.deepEqual(Object.keys(d.store.loadState().stats), ['aller|ind.pc']);
  assert.deepEqual(seen, ['idle', 'syncing', 'ok', 'off']);
  // A new instance over the same storage finds the persisted settings.
  d.sync.join(KEY);
  assert.equal(createSyncSettings(d.storage).key(), KEY);
});

test('runs never overlap; a trigger during a run causes exactly one more', async () => {
  const b = backend();
  let inFlight = 0;
  let maxInFlight = 0;
  const slow = async (url, init) => {
    inFlight += 1; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    try { return await b.fetch(url, init); } finally { inFlight -= 1; }
  };
  const d = device(slow);
  d.store.saveStats({ 'aller|ind.pc': entry(3, 2, 50) });
  const p1 = d.sync.run();
  // An answer recorded while the first run is in flight, then two triggers.
  d.store.saveStats({ 'aller|ind.pc': entry(4, 3, 60) });
  const p2 = d.sync.run();
  const p3 = d.sync.run();
  assert.equal(p1, p2);
  assert.equal(p2, p3);
  assert.equal((await p1).state, 'ok');
  assert.equal(maxInFlight, 1);
  assert.equal(b.doc().doc.stats['aller|ind.pc'].seen, 4);
  const gets = b.calls.filter((c) => c.method === 'GET').length;
  assert.equal(gets, 2);
});

test('an answer recorded during the pull is kept and uploaded', async () => {
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70) });
  await a.sync.run();
  let c;
  const fetch = async (url, init = {}) => {
    const res = await b.fetch(url, init);
    if ((init.method ?? 'GET') === 'GET') c.store.saveStats({ 'aller|ind.pc': entry(1, 1, 80) });
    return res;
  };
  c = device(fetch);
  await c.sync.run();
  assert.deepEqual(Object.keys(c.store.loadState().stats).sort(), ['aller|ind.pc', 'avoir|ind.pc']);
  assert.deepEqual(Object.keys(b.doc().doc.stats), ['aller|ind.pc', 'avoir|ind.pc']);
});

test('disconnecting during a run: the late answer does not touch local state', async () => {
  const b = backend();
  const a = device(b.fetch);
  a.store.saveStats({ 'avoir|ind.pc': entry(5, 5, 70) });
  await a.sync.run();
  let c;
  const fetch = async (url, init) => { const res = await b.fetch(url, init); c.sync.disconnect(); return res; };
  c = device(fetch);
  const st = await c.sync.run();
  assert.equal(st.state, 'off');
  assert.deepEqual(c.store.loadState().stats, {});
  assert.equal(c.settings.syncedAt(), 0);
});

test('settings storage that throws falls back to memory', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  const s = createSyncSettings(broken);
  assert.equal(s.key(), null);
  s.setKey(KEY);
  s.setSyncedAt(5);
  assert.equal(s.key(), KEY);
  assert.equal(s.syncedAt(), 5);
  s.clear();
  assert.equal(s.key(), null);
  // Corrupt saved settings read as none.
  assert.equal(createSyncSettings(memStorage({ 'conjugeur.sync': '{"key":"zz","at":"x"}' })).key(), null);
});

// --- normalize: statistics move from verb keys to pattern keys on every merge ---

// aller is its own pattern; parler and donner share one.
const PATTERN_OF = { aller: '~aller', parler: '~parler', donner: '~parler' };
const normalize = (state) => rekeyState(state, (v) => PATTERN_OF[v] ?? null);
const full = (last, o = {}) => ({ seen: 2, right: 1, streak: 1, box: 1, due: last + 100, first: 1, last, ...o });

test('normalize: verb keys from an old-version device never reach the new device or stay in the document', async () => {
  const b = backend();
  const oldDevice = device(b.fetch); // previous app version: no normalize, verb keys
  const newDevice = device(b.fetch, { normalize });
  oldDevice.store.saveStats({ 'parler|ind.pc': full(50), 'donner|ind.pc': full(60, { box: 0, due: 60 }), 'aller|ind.pc': full(40) });
  newDevice.store.saveStats({ '~aller|ind.pc': full(90, { box: 3 }) });
  await oldDevice.sync.run();
  assert.deepEqual(Object.keys(b.doc().doc.stats), ['aller|ind.pc', 'donner|ind.pc', 'parler|ind.pc']);

  await newDevice.sync.run();
  const mine = newDevice.store.loadState().stats;
  assert.deepEqual(Object.keys(mine), ['~aller|ind.pc', '~parler|ind.pc']);
  assert.deepEqual(mine['~aller|ind.pc'], full(90, { box: 3 }), 'older verb entry dropped');
  assert.deepEqual(mine['~parler|ind.pc'], { seen: 4, right: 2, streak: 1, box: 0, due: 60, first: 1, last: 60 });
  // The uploaded document holds pattern keys only.
  assert.deepEqual(Object.keys(b.doc().doc.stats), ['~aller|ind.pc', '~parler|ind.pc']);
  assert.equal(newDevice.changes(), 1);

  // Nothing new: the next sync of the new device only pulls.
  b.calls.length = 0;
  await newDevice.sync.run();
  assert.deepEqual(b.calls.map((c) => c.method), ['GET']);
  assert.equal(newDevice.changes(), 1);
});

test('normalize: the old device keeps uploading its verb keys; they never resurrect or regress anything', async () => {
  const b = backend();
  const oldDevice = device(b.fetch);
  const newDevice = device(b.fetch, { normalize });
  oldDevice.store.saveStats({ 'parler|ind.pc': full(50, { box: 0, due: 50 }), 'donner|ind.pc': full(60) });
  await oldDevice.sync.run();
  await newDevice.sync.run();
  // The learner moves on, on the new device.
  const progressed = { '~parler|ind.pc': { seen: 9, right: 7, streak: 4, box: 4, due: 9000, first: 1, last: 500 } };
  newDevice.store.saveStats(progressed);
  await newDevice.sync.run();

  for (let round = 0; round < 3; round++) {
    // The old device pulls the pattern keys (unknown to it, kept as they are) and uploads its verb keys again.
    await oldDevice.sync.run();
    const theirs = oldDevice.store.loadState().stats;
    assert.deepEqual(Object.keys(theirs).sort(), ['donner|ind.pc', 'parler|ind.pc', '~parler|ind.pc'].sort());
    assert.deepEqual(theirs['~parler|ind.pc'], progressed['~parler|ind.pc']);
    assert.ok('parler|ind.pc' in b.doc().doc.stats, 'old keys are back in the document');
    // The new device folds them away again, with no effect on its progress.
    await newDevice.sync.run();
    assert.deepEqual(newDevice.store.loadState().stats, progressed);
    assert.deepEqual(b.doc().doc.stats, progressed);
  }
  assert.equal(newDevice.changes(), 1, 'local state only changed at the first sync');

  // Once updated, the old device moves its keys itself (as main.js does at start) and all is quiet.
  oldDevice.store.replaceState(normalize(oldDevice.store.loadState()));
  assert.deepEqual(oldDevice.store.loadState().stats, progressed);
});

test('normalize: an answer given on the old device after the fold is taken in once', async () => {
  const b = backend();
  const oldDevice = device(b.fetch);
  const newDevice = device(b.fetch, { normalize });
  newDevice.store.saveStats({ '~parler|ind.pc': full(500, { box: 4, due: 9000 }) });
  await newDevice.sync.run();
  oldDevice.store.saveStats({ 'donner|ind.pc': { seen: 1, right: 0, streak: 0, box: 0, due: 700, first: 700, last: 700 } });
  await oldDevice.sync.run();
  await newDevice.sync.run();
  const after = newDevice.store.loadState().stats;
  assert.deepEqual(after, { '~parler|ind.pc': { seen: 3, right: 1, streak: 0, box: 0, due: 700, first: 1, last: 700 } });
  await oldDevice.sync.run();
  await newDevice.sync.run();
  assert.deepEqual(newDevice.store.loadState().stats, after);
});

test('normalize: a clear on the new device still voids what the old device answered before it', async () => {
  const b = backend();
  const oldDevice = device(b.fetch);
  const newDevice = device(b.fetch, { normalize });
  oldDevice.store.saveStats({ 'parler|ind.pc': full(50), 'donner|ind.pc': full(900) });
  await oldDevice.sync.run();
  newDevice.store.clearStats(600);
  await newDevice.sync.run();
  assert.deepEqual(newDevice.store.loadState().stats, { '~parler|ind.pc': full(900) });
  assert.equal(b.doc().doc.resetAt, 600);
});
