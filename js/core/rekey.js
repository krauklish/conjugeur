// Statistics used to be keyed by verb (« parler|ind.pc »); they are keyed by
// conjugation pattern (« ~parler|ind.pc »). This module moves verb keys to
// pattern keys. Pure: no storage, no clock.
//
// It runs at every start AND on the result of every sync merge (see sync.js):
// a device still on the previous app version can upload verb keys at any time,
// and keeps re-uploading the same ones until it updates. So the rule must be
// idempotent, and an old entry that comes back must not undo newer progress.
//
// Rule, per pattern × form. P is the entry already under the pattern key, if any.
//   1. A verb entry is absorbed only if it was answered after P (its `last` is
//      later), or if P has no answer yet. An entry answered before P is dropped:
//      that is the loss merge() already accepts when two devices answer the same
//      item before syncing. It is also what makes a second run a no-op: once
//      absorbed, the result's `last` is that of the newest entry it took in.
//   2. P and the absorbed entries are combined conservatively, so that the item
//      is reviewed sooner rather than later: the LOWEST box and the EARLIEST due
//      date among them, the shortest streak, the earliest `first`. One verb of
//      the pattern in relearning puts the whole pattern in relearning.
//   3. Counters (`seen`, `right`) are summed: they were answers to this pattern.
//      `last` is the latest. The sentence cursor `n` is the largest of all the
//      entries, absorbed or not, as in merge(): a cursor only moves forward.
//   4. The verb keys are removed. Keys of verbs the app does not know (a verb
//      dropped from the lessons) and pattern keys are left exactly as they are.
//
// Known imprecision: if an old-version device keeps answering a verb after its
// entry was absorbed, the entry comes back with a later `last` and its counters
// are added a second time (they are cumulative). The schedule is unaffected and
// the success rate barely; an old version updates itself at its next start.

import { lastOf } from './scheduler.js';
import { isPatternId } from './patterns.js';

const nat = (v) => Number.isInteger(v) && v >= 0;
const scheduled = (e) => nat(e.box) && Number.isFinite(e.due);
const answered = (e) => e?.seen > 0;

// Step 2 and 3 for a non-empty list of answered entries.
function combine(entries) {
  const out = {
    seen: entries.reduce((s, e) => s + e.seen, 0),
    right: entries.reduce((s, e) => s + e.right, 0),
    streak: Math.min(...entries.map((e) => e.streak ?? 0)),
  };
  const withSchedule = entries.filter(scheduled);
  if (withSchedule.length) {
    out.box = Math.min(...withSchedule.map((e) => e.box));
    out.due = Math.min(...withSchedule.map((e) => e.due));
  }
  const firsts = entries.map((e) => e.first).filter(Number.isFinite);
  if (firsts.length) out.first = Math.min(...firsts);
  out.last = Math.max(...entries.map(lastOf));
  return out;
}

// The pattern entry after taking in the verb entries `olds` (possibly none answered).
function absorb(existing, olds) {
  const base = answered(existing) ? existing : null;
  const fresh = olds.filter((o) => answered(o) && (!base || lastOf(o) > lastOf(base)));
  const n = Math.max(existing?.n ?? 0, ...olds.map((o) => o.n ?? 0));
  let out;
  if (fresh.length) out = combine(base ? [base, ...fresh] : fresh);
  else if (existing) out = { ...existing };
  else if (n > 0) out = { seen: 0, right: 0, streak: 0, last: 0 }; // only cursors: what a cleared entry leaves
  else return null;
  if (n > 0) out.n = n;
  return out;
}

/**
 * stats with every verb key moved to its pattern key.
 * patternOf(infinitive) -> pattern id, or null for a verb the app does not know.
 * Returns the same object when there is nothing to move.
 */
export function rekeyStats(stats, patternOf) {
  const moved = new Map(); // pattern key -> verb entries to absorb
  for (const [key, entry] of Object.entries(stats ?? {})) {
    const bar = key.indexOf('|');
    if (bar < 0 || isPatternId(key)) continue;
    const pattern = patternOf(key.slice(0, bar));
    if (!pattern) continue;
    const target = pattern + key.slice(bar);
    moved.set(target, [...(moved.get(target) ?? []), { key, entry }]);
  }
  if (moved.size === 0) return stats ?? {};

  const gone = new Set([...moved.values()].flat().map((m) => m.key));
  const out = {};
  for (const [key, entry] of Object.entries(stats)) if (!gone.has(key)) out[key] = entry;
  for (const [target, olds] of moved) {
    const entry = absorb(out[target], olds.map((m) => m.entry));
    if (entry) out[target] = entry;
  }
  // Sorted, like merge()'s output, so the result does not depend on key order.
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

// The same for a whole persisted state (the document that is synced).
export function rekeyState(state, patternOf) {
  const stats = rekeyStats(state?.stats, patternOf);
  return stats === state?.stats ? state : { ...state, stats };
}
