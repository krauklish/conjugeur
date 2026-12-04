// Request handler of the sync backend: one JSON document per sync key.
// Plain JS with no imports, so the same code runs in the Cloudflare Worker
// (worker.js) and under node:test against a fake KV.
//
//   GET /s/<key>   -> 200 { version, doc }        (never stored: version 0, doc null)
//   PUT /s/<key>   <- { version, doc }            version = the one the caller last read
//                  -> 200 { version }             stored as version + 1
//                  -> 409 { version, doc }        someone wrote in between: merge and retry
//
// There are no accounts. The key is a random 128-bit value made by the client
// and is the only credential: whoever knows it can read and replace the document.
//
// The version check is best effort. KV has no compare-and-set, so two PUTs
// landing at the same moment can both pass it and the later write wins. That
// is acceptable here: the client's merge is commutative and idempotent and
// every client re-merges on its next sync, so a lost write is repaired the
// next time the device that made it syncs. KV reads can also lag a write by
// up to a minute, with the same remedy.

// 128 bits as 32 lowercase hex digits. Anything else is not looked up at all.
const KEY_RE = /^[0-9a-f]{32}$/;
// The state is a few tens of KB at most; the cap only stops abuse.
export const MAX_BODY_BYTES = 256 * 1024;

// Where the app is served: GitHub Pages redirects krauklish.github.io to the
// custom domain, so the browser's Origin is krauklish.net. Both are listed in
// case the redirect ever goes away.
export const DEFAULT_ORIGINS = ['https://krauklish.net', 'https://krauklish.github.io'];
// Development: any port on the local machine.
const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isVersion = (v) => Number.isSafeInteger(v) && v >= 0;

// Reads the body as text, giving up as soon as it exceeds `max` bytes, so an
// oversized upload is not buffered whole. Returns null when too large.
async function readCapped(request, max) {
  const declared = Number(request.headers.get('content-length'));
  if (declared > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { bytes.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(bytes);
}

// What is stored under a key: { v, doc }. Anything unreadable counts as never stored.
function parseStored(text) {
  try {
    const s = JSON.parse(text);
    if (isObj(s) && isVersion(s.v) && isObj(s.doc)) return { version: s.v, doc: s.doc };
  } catch { /* fall through */ }
  return { version: 0, doc: null };
}

// kv: { get(key) -> Promise<string|null>, put(key, string) -> Promise } (the
// Workers KV binding has this shape).
export function createHandler({ kv, origins = DEFAULT_ORIGINS, maxBytes = MAX_BODY_BYTES } = {}) {
  const allowed = (origin) => origins.includes(origin) || LOCAL_ORIGIN_RE.test(origin);

  return async function handle(request) {
    const origin = request.headers.get('origin');
    // Browsers always send Origin on cross-origin requests; a page from any
    // other site is refused. Requests without one (curl, tests) are not
    // browsers and gain nothing from CORS either way: the key is what protects
    // a document.
    if (origin !== null && !allowed(origin)) return json(403, { error: 'origin' }, null);
    const reply = (status, body) => json(status, body, origin);

    const m = /^\/s\/([^/]+)$/.exec(new URL(request.url).pathname);
    if (!m) return reply(404, { error: 'not_found' });

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors(origin),
          'access-control-allow-methods': 'GET, PUT, OPTIONS',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        },
      });
    }

    if (!KEY_RE.test(m[1])) return reply(400, { error: 'key' });
    const key = m[1];

    if (request.method === 'GET') {
      return reply(200, parseStored(await kv.get(key)));
    }

    if (request.method === 'PUT') {
      const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') return reply(415, { error: 'content_type' });
      const text = await readCapped(request, maxBytes);
      if (text === null) return reply(413, { error: 'too_large' });
      let body;
      try { body = JSON.parse(text); } catch { return reply(400, { error: 'json' }); }
      if (!isObj(body) || !isVersion(body.version) || !isObj(body.doc)) return reply(400, { error: 'body' });

      // Read-then-write, not atomic: see the note at the top of the file.
      const current = parseStored(await kv.get(key));
      if (current.version !== body.version) return reply(409, current);
      const version = current.version + 1;
      await kv.put(key, JSON.stringify({ v: version, doc: body.doc }));
      return reply(200, { version });
    }

    return new Response(null, { status: 405, headers: { ...cors(origin), allow: 'GET, PUT, OPTIONS' } });
  };
}

function cors(origin) {
  // `Vary` even without an origin, so a shared cache never serves one origin's
  // headers to another.
  return origin === null ? { vary: 'Origin' } : { 'access-control-allow-origin': origin, vary: 'Origin' };
}

function json(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
