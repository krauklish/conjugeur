// Local stand-in for the Worker, for development: the same handler over an
// in-memory KV (emptied on restart). Not deployed.
//
//   node sync/dev-server.mjs [port]      default 8787
//
// Then set SYNC_URL in js/config.js to http://localhost:8787 while developing
// (do not commit that).

import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHandler } from './handler.js';

export function memoryKV() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, String(v)); }, raw: m };
}

// Node's http <-> the fetch-style handler.
export function serve(handle, port = 8787) {
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      const response = await handle(new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: req.headers,
        body: hasBody ? Buffer.concat(chunks) : undefined,
      }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(500).end();
    }
  });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve(server)); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8787;
  await serve(createHandler({ kv: memoryKV() }), port);
  console.log(`sync stand-in on http://localhost:${port} (in memory)`);
}
