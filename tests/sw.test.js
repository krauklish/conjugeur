import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SW_PATH, expected, parseConstants, renderConstants, rewrite,
} from '../tools/build-sw.mjs';

const src = readFileSync(SW_PATH, 'utf8');
const actual = parseConstants(src);
const want = expected();

test('sw.js PRECACHE matches the files on disk', () => {
  assert.deepEqual(actual.precache, ['./', ...want.files],
    'sw.js PRECACHE is stale: run `npm run sw`');
});

test('sw.js VERSION matches the content hash', () => {
  assert.equal(actual.version, want.version, 'sw.js VERSION is stale: run `npm run sw`');
});

test('render step is idempotent', () => {
  const block = renderConstants(want.version, want.files);
  const once = rewrite(src, block);
  assert.equal(rewrite(once, block), once);
  assert.deepEqual(parseConstants(once).precache, ['./', ...want.files]);
});

test('every PRECACHE entry is a relative URL', () => {
  for (const u of actual.precache) {
    assert.ok(!u.startsWith('/') && !/^[a-z]+:/i.test(u), `not relative: ${u}`);
  }
  assert.ok(!actual.precache.includes('sw.js'));
  assert.ok(actual.precache.includes('index.html'));
});

// The worker's fetch handler, run against stubs: which requests does it take over?
function takenOver(request) {
  const listeners = {};
  const self = {
    location: { origin: 'https://krauklish.github.io' },
    registration: { scope: 'https://krauklish.github.io/conjugeur/' },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const caches = { open: async () => ({ match: async () => new Response('cached') }) };
  new Function('self', 'caches', src)(self, caches);
  let responded = false;
  listeners.fetch({ request, respondWith: (p) => { responded = true; Promise.resolve(p).catch(() => {}); } });
  return responded;
}

test('sync requests (cross-origin) are left to the network, never served or cached', () => {
  const sync = 'https://conjugeur-sync.example.workers.dev/s/0123456789abcdef0123456789abcdef';
  assert.equal(takenOver({ method: 'GET', url: sync, mode: 'cors' }), false);
  assert.equal(takenOver({ method: 'PUT', url: sync, mode: 'cors' }), false);
  assert.equal(takenOver({ method: 'OPTIONS', url: sync, mode: 'cors' }), false);
  // Control: the app's own files are served by the worker.
  assert.equal(takenOver({ method: 'GET', url: 'https://krauklish.github.io/conjugeur/js/main.js', mode: 'cors' }), true);
});
