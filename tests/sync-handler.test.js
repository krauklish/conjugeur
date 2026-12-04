import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, MAX_BODY_BYTES } from '../sync/handler.js';
import { fakeKV } from './helpers/fake-kv.js';

const KEY = '0123456789abcdef0123456789abcdef';
const APP = 'https://krauklish.github.io';
const url = (key = KEY) => `https://sync.example/s/${key}`;

function setup() {
  const kv = fakeKV();
  const handle = createHandler({ kv });
  const get = (key, headers = {}) => handle(new Request(url(key), { headers }));
  const put = (key, body, headers = { 'content-type': 'application/json' }) => handle(new Request(url(key), {
    method: 'PUT', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { kv, handle, get, put };
}

test('GET of a key never stored is empty, not an error', async () => {
  const { get } = setup();
  const res = await get(KEY);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { version: 0, doc: null });
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('PUT stores, bumps the version, GET returns it', async () => {
  const { get, put } = setup();
  const res = await put(KEY, { version: 0, doc: { stats: { a: 1 } } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { version: 1 });
  assert.deepEqual(await (await get(KEY)).json(), { version: 1, doc: { stats: { a: 1 } } });
  assert.deepEqual(await (await put(KEY, { version: 1, doc: { stats: { a: 2 } } })).json(), { version: 2 });
  assert.deepEqual(await (await get(KEY)).json(), { version: 2, doc: { stats: { a: 2 } } });
});

test('PUT with a stale version is a conflict that carries the current copy and stores nothing', async () => {
  const { get, put } = setup();
  await put(KEY, { version: 0, doc: { n: 1 } });
  for (const version of [0, 2]) {
    const res = await put(KEY, { version, doc: { n: 99 } });
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { version: 1, doc: { n: 1 } });
  }
  assert.deepEqual(await (await get(KEY)).json(), { version: 1, doc: { n: 1 } });
});

test('documents under different keys are separate', async () => {
  const { get, put } = setup();
  const other = 'f'.repeat(32);
  await put(KEY, { version: 0, doc: { n: 1 } });
  assert.deepEqual(await (await get(other)).json(), { version: 0, doc: null });
});

test('key format is strict', async () => {
  const { get, put, kv } = setup();
  const bad = ['abc', KEY.toUpperCase(), `${KEY}0`, KEY.slice(1), `${KEY.slice(0, 31)}g`, '..%2f', encodeURIComponent(`${KEY}\n`)];
  for (const key of bad) {
    assert.equal((await get(key)).status, 400, key);
    assert.equal((await put(key, { version: 0, doc: {} })).status, 400, key);
  }
  assert.equal(kv.raw.size, 0);
});

test('only /s/<key> exists; other methods are refused', async () => {
  const { handle } = setup();
  for (const path of ['/', '/s', '/s/', `/s/${KEY}/x`, `/x/${KEY}`]) {
    assert.equal((await handle(new Request(`https://sync.example${path}`))).status, 404, path);
  }
  for (const method of ['POST', 'DELETE', 'PATCH']) {
    assert.equal((await handle(new Request(url(), { method }))).status, 405, method);
  }
});

test('PUT accepts JSON only', async () => {
  const { put, kv } = setup();
  const body = { version: 0, doc: {} };
  assert.equal((await put(KEY, body, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await put(KEY, body, {})).status, 415);
  assert.equal((await put(KEY, body, { 'content-type': 'application/json; charset=utf-8' })).status, 200);
  assert.equal((await put(KEY, '{not json')).status, 400);
  for (const b of [[], 'x', null, { doc: {} }, { version: -1, doc: {} }, { version: 1.5, doc: {} },
    { version: '1', doc: {} }, { version: 1 }, { version: 1, doc: [] }, { version: 1, doc: null }]) {
    assert.equal((await put(KEY, b)).status, 400, JSON.stringify(b));
  }
  assert.equal(kv.raw.size, 1);
});

test('body size is capped', async () => {
  const { put, handle, kv } = setup();
  const pad = (n) => JSON.stringify({ version: 0, doc: { pad: 'x'.repeat(n) } });
  assert.equal((await put(KEY, pad(MAX_BODY_BYTES))).status, 413);
  // Streamed without a Content-Length: still cut off.
  const big = new TextEncoder().encode(pad(MAX_BODY_BYTES));
  const stream = new ReadableStream({
    start(c) { c.enqueue(big.slice(0, 1000)); c.enqueue(big.slice(1000)); c.close(); },
  });
  const res = await handle(new Request(url(), {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half',
  }));
  assert.equal(res.status, 413);
  assert.equal(kv.raw.size, 0);
  // Counted in bytes, not characters.
  const small = createHandler({ kv, maxBytes: 40 });
  const mk = (s) => new Request(url(), {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 0, doc: { s } }),
  });
  assert.equal((await small(mk('aaaaaaaa'))).status, 200);
  assert.equal((await small(mk('éééééééé'))).status, 413);
});

test('a corrupt stored value reads as never stored', async () => {
  const { get, kv } = setup();
  kv.raw.set(KEY, '{broken');
  assert.deepEqual(await (await get(KEY)).json(), { version: 0, doc: null });
});

test('CORS: the app origin and localhost are allowed, others refused', async () => {
  const { get, put, kv } = setup();
  for (const origin of [APP, 'https://krauklish.net', 'http://localhost:5173', 'http://127.0.0.1:8080', 'http://localhost']) {
    const res = await get(KEY, { origin });
    assert.equal(res.status, 200, origin);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
    assert.match(res.headers.get('vary'), /Origin/);
  }
  for (const origin of ['https://evil.example', 'https://krauklish.github.io.evil.example', 'http://krauklish.github.io',
    'https://krauklish.net.evil.example', 'http://krauklish.net', 'https://www.krauklish.net',
    'https://localhost:5173', 'http://localhost.evil.example', 'null']) {
    const res = await get(KEY, { origin });
    assert.equal(res.status, 403, origin);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    const w = await put(KEY, { version: 0, doc: {} }, { origin, 'content-type': 'application/json' });
    assert.equal(w.status, 403, origin);
  }
  assert.equal(kv.raw.size, 0);
  // Error answers to an allowed origin are readable by it too.
  const conflict = await put(KEY, { version: 5, doc: {} }, { origin: APP, 'content-type': 'application/json' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.headers.get('access-control-allow-origin'), APP);
});

test('CORS preflight', async () => {
  const { handle } = setup();
  const pre = (origin) => handle(new Request(url(), {
    method: 'OPTIONS',
    headers: { origin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' },
  }));
  const ok = await pre(APP);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), APP);
  assert.match(ok.headers.get('access-control-allow-methods'), /PUT/);
  assert.match(ok.headers.get('access-control-allow-headers'), /content-type/i);
  const no = await pre('https://evil.example');
  assert.equal(no.status, 403);
  assert.equal(no.headers.get('access-control-allow-origin'), null);
});
