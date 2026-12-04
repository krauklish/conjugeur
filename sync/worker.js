// Cloudflare Worker entry: binds the handler to the KV namespace `DOCS`
// (declared in wrangler.jsonc). All logic lives in handler.js.

import { createHandler } from './handler.js';

export default {
  async fetch(request, env) {
    try {
      return await createHandler({ kv: env.DOCS })(request);
    } catch {
      // A KV outage must reach the client as a plain failure it retries later,
      // with CORS headers left off on purpose: nothing in the body is useful.
      return new Response(null, { status: 503 });
    }
  },
};
