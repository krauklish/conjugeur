// The persisted state as plain data: its shape, tolerant sanitising, and a
// pure merge of two copies (two devices). No storage, no DOM, no network.
//
//   { off: { verbs, forms }, offAt, resetAt, stats: { <key>: entry } }
//
// entry = { seen, right, streak, box?, due?, first?, last?, n? }
//   last  ms of the last answer; decides which copy of an entry is newer
//   n     sentence cursor: how many corpus sentences were consumed for the item
// offAt    ms of the last selection save (0 = never saved since this field exists)
// resetAt  ms of the last "clear statistics" (0 = never); answers up to it are
//          void, cursors are kept
//
// Stats keys are opaque strings here: nothing below parses them, so items can
// be re-keyed later without touching this module.

import { lastOf } from './scheduler.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strArr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const nat = (v) => Number.isInteger(v) && v >= 0;
// Timestamps: a malformed one counts as "never" rather than poisoning a merge.
const stamp = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);

export function sanitizeStats(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [k, e] of Object.entries(raw)) {
    // '__proto__' as a key would set the prototype of `out` instead of an entry.
    if (k === '__proto__') continue;
    if (!isObj(e) || !nat(e.seen) || !nat(e.right) || e.right > e.seen) continue;
    out[k] = { seen: e.seen, right: e.right, streak: nat(e.streak) ? e.streak : 0 };
    // Spaced-repetition schedule: optional, kept only when well formed.
    if (nat(e.box) && e.box <= 5 && Number.isFinite(e.due)) { out[k].box = e.box; out[k].due = e.due; }
    if (Number.isFinite(e.first)) out[k].first = e.first;
    // Not invented when absent: a legacy entry gets a derived `last` (lastOf),
    // never "now", so old data cannot pass for fresh.
    if (Number.isFinite(e.last) && e.last >= 0) out[k].last = e.last;
    // 0 is the default and is left out, so there is one spelling of "no cursor".
    if (nat(e.n) && e.n > 0) out[k].n = e.n;
  }
  return out;
}

export function sanitize(raw) {
  const r = isObj(raw) ? raw : {};
  const off = isObj(r.off) ? r.off : {};
  return {
    off: { verbs: strArr(off.verbs), forms: strArr(off.forms) },
    offAt: stamp(r.offAt),
    resetAt: stamp(r.resetAt),
    stats: sanitizeStats(r.stats),
  };
}

// Total order on entries: later answer first, then the counters and schedule,
// so that two different entries with the same `last` still have one winner
// whatever the argument order. Entries that compare equal differ at most in `n`.
const RANK = ['seen', 'right', 'streak', 'box', 'due', 'first'];
// A missing optional field ranks below any value. Compared, not subtracted:
// -Infinity - -Infinity is NaN, which would end the walk with no winner.
const rank = (entry, field) => entry[field] ?? -Infinity;
function compareEntries(x, y) {
  const lx = lastOf(x);
  const ly = lastOf(y);
  if (lx !== ly) return lx < ly ? -1 : 1;
  for (const f of RANK) {
    const vx = rank(x, f);
    const vy = rank(y, f);
    if (vx !== vy) return vx < vy ? -1 : 1;
  }
  return 0;
}

// A clear on one device removes what the other device answered before it.
// resetAt = 0 means "never cleared" and removes nothing (legacy entries may
// have last = 0).
const survives = (entry, resetAt) => !(resetAt > 0 && lastOf(entry) <= resetAt);

// What a cleared entry leaves behind: only its sentence cursor. The cursor
// outlives a clear for two reasons. It makes `n` a plain grow-only maximum,
// which is what keeps merge associative when a reset and a cursor meet in
// different orders; and sentences already used are not served again right
// after clearing.
const stub = (n) => ({ seen: 0, right: 0, streak: 0, last: 0, n });
const cleared = (entry) => (entry.n > 0 ? stub(entry.n) : null);

// "Clear statistics" applied to a stats object: every answer goes, cursors stay.
export function clearedStats(stats) {
  const out = {};
  for (const [key, e] of Object.entries(sanitizeStats(stats))) {
    if (cleared(e)) out[key] = cleared(e);
  }
  return out;
}

function mergeEntry(x, y) {
  const w = compareEntries(x, y) >= 0 ? x : y;
  const out = { ...w, last: lastOf(w) };
  // The cursor only moves forward: a sentence consumed on either device stays
  // consumed, whichever answer wins.
  const n = Math.max(x.n ?? 0, y.n ?? 0);
  if (n > 0) out.n = n;
  return out;
}

const sortedUnion = (x, y) => [...new Set([...x, ...y])].sort();

// Selection is last-writer-wins. With equal timestamps (typically both 0: no
// device has saved a selection since `offAt` exists) the union of what is
// switched off is kept, so a first sync never silently re-enables anything.
function mergeOff(a, b) {
  const [x, y] = a.offAt === b.offAt ? [a.off, b.off] : a.offAt > b.offAt ? [a.off, null] : [b.off, null];
  return { verbs: sortedUnion(x.verbs, y?.verbs ?? []), forms: sortedUnion(x.forms, y?.forms ?? []) };
}

// Merge two copies of the persisted state. Commutative, associative and
// idempotent, so devices may sync in any order, any number of times.
// Per stats key the entry answered last wins as a whole: counters are not
// summed. Known loss: when the same key is answered on two devices before
// either syncs, the earlier of those answers disappears from the counters.
// Output is in a normal form (sorted keys and lists, `last` filled in), so
// both argument orders serialise identically.
export function merge(a, b) {
  const sa = sanitize(a);
  const sb = sanitize(b);
  const resetAt = Math.max(sa.resetAt, sb.resetAt);
  const stats = {};
  const keys = [...new Set([...Object.keys(sa.stats), ...Object.keys(sb.stats)])].sort();
  for (const key of keys) {
    // Apply the merged reset first, so an answer from before it cannot win.
    const live = [sa.stats[key], sb.stats[key]]
      .map((e) => (!e || survives(e, resetAt) ? e : cleared(e)))
      .filter(Boolean);
    if (live.length) stats[key] = mergeEntry(live[0], live[live.length - 1]);
  }
  return { off: mergeOff(sa, sb), offAt: Math.max(sa.offAt, sb.offAt), resetAt, stats };
}
