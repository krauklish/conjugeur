// In-memory stand-in for a Workers KV namespace (the two calls the handler uses).
export function fakeKV() {
  const m = new Map();
  return {
    get: async (k) => (m.has(k) ? m.get(k) : null),
    put: async (k, v) => { m.set(k, String(v)); },
    raw: m,
  };
}
