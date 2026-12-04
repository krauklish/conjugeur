// Moving saved statistics from verb keys to pattern keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rekeyStats, rekeyState } from '../js/core/rekey.js';
import { merge, sanitize } from '../js/core/state.js';
import { createStore } from '../js/core/store.js';
import { VERBS } from '../js/data/verbs.js';
import { SIMPLE_FORM_IDS } from '../js/data/forms.js';
import { PATTERN_MODELS, PATTERN_ALONE } from '../js/data/patterns.js';
import { createPatterns } from '../js/core/patterns.js';

const DAY = 24 * 60 * 60 * 1000;
const T = 1_800_000_000_000;

// p1 = { a, b, c }, p2 = { d }; anything else is a verb the app does not know.
const PATTERN = { a: '~p1', b: '~p1', c: '~p1', d: '~p2' };
const patternOf = (v) => PATTERN[v] ?? null;
const rekey = (stats) => rekeyStats(stats, patternOf);

// A complete entry answered at `last`.
const e = (last, o = {}) => ({ seen: 2, right: 1, streak: 1, box: 1, due: last + DAY, first: last - 5 * DAY, last, ...o });

test('a single verb entry moves to its pattern key unchanged', () => {
  const entry = e(T);
  assert.deepEqual(rekey({ 'd|x': entry }), { '~p2|x': entry });
  // The rest of the key is kept as it is, whatever it holds.
  assert.deepEqual(Object.keys(rekey({ 'd|subj.present': entry, 'd|x|y': entry })), ['~p2|subj.present', '~p2|x|y']);
});

test('collapse: lowest box, earliest due, shortest streak, summed counters, latest answer', () => {
  const out = rekey({
    'a|x': { seen: 10, right: 9, streak: 6, box: 5, due: T + 30 * DAY, first: T - 90 * DAY, last: T },
    'b|x': { seen: 4, right: 1, streak: 0, box: 0, due: T - 2 * DAY, first: T - 40 * DAY, last: T - 2 * DAY },
    'c|x': { seen: 3, right: 3, streak: 3, box: 3, due: T + 4 * DAY, first: T - 10 * DAY, last: T - 3 * DAY },
    'a|y': { seen: 1, right: 1, streak: 1, box: 1, due: T + DAY, first: T, last: T },
  });
  assert.deepEqual(out, {
    // One verb in relearning puts the pattern in relearning, due at once.
    '~p1|x': { seen: 17, right: 13, streak: 0, box: 0, due: T - 2 * DAY, first: T - 90 * DAY, last: T },
    '~p1|y': { seen: 1, right: 1, streak: 1, box: 1, due: T + DAY, first: T, last: T },
  });
});

test('collapse is conservative: never a later review than any of its parts', () => {
  const parts = {
    'a|x': e(T - 9 * DAY, { box: 4, due: T + 5 * DAY }),
    'b|x': e(T - 1 * DAY, { box: 2, due: T + 2 * DAY }),
    'c|x': e(T - 20 * DAY, { box: 5, due: T + 10 * DAY }),
  };
  const out = rekey(parts)['~p1|x'];
  for (const p of Object.values(parts)) {
    assert.ok(out.due <= p.due);
    assert.ok(out.box <= p.box);
  }
});

test('the result does not depend on key order', () => {
  const entries = [['a|x', e(T, { box: 3, due: T + 7 * DAY })], ['c|x', e(T - DAY, { box: 0, due: T - DAY })], ['b|x', e(T - 2 * DAY)], ['d|x', e(T)]];
  const forward = rekey(Object.fromEntries(entries));
  const backward = rekey(Object.fromEntries([...entries].reverse()));
  assert.deepEqual(forward, backward);
  assert.equal(JSON.stringify(forward), JSON.stringify(backward));
});

test('idempotent: a second run changes nothing, and returns the same object', () => {
  const once = rekey({ 'a|x': e(T), 'b|x': e(T - DAY, { box: 0, due: T - DAY }), 'd|y': e(T), '~p2|x': e(T) });
  assert.equal(rekey(once), once);
  const none = { '~p1|x': e(T) };
  assert.equal(rekey(none), none);
  assert.deepEqual(rekey(undefined), {});
});

test('old keys that come back do not undo newer progress', () => {
  const old = { 'a|x': e(T - 5 * DAY, { box: 0, due: T - 5 * DAY }), 'b|x': e(T - 6 * DAY) };
  const migrated = rekey(old);
  // The pattern is then answered: it moves on.
  const progressed = { '~p1|x': { ...migrated['~p1|x'], seen: 7, right: 5, streak: 2, box: 2, due: T + 3 * DAY, last: T } };
  // An old-version device uploads the same verb entries again.
  assert.deepEqual(rekey({ ...progressed, ...old }), progressed);
  // Right after the first run too (same `last` as the newest absorbed entry).
  assert.deepEqual(rekey({ ...migrated, ...old }), migrated);
});

test('a verb entry answered after the pattern entry is absorbed, conservatively', () => {
  const p = { seen: 6, right: 6, streak: 6, box: 4, due: T + 14 * DAY, first: T - 30 * DAY, last: T };
  // Old-version device, later: the learner failed verb b.
  const late = { seen: 3, right: 1, streak: 0, box: 0, due: T + DAY, first: T - 8 * DAY, last: T + DAY };
  const out = rekey({ '~p1|x': p, 'b|x': late });
  assert.deepEqual(out, { '~p1|x': { seen: 9, right: 7, streak: 0, box: 0, due: T + DAY, first: T - 30 * DAY, last: T + DAY } });
  // …once: when it comes back unchanged, nothing moves.
  assert.deepEqual(rekey({ ...out, 'b|x': late }), out);
  // Of several returning entries, only those answered after the pattern entry count.
  const mixed = rekey({ '~p1|x': p, 'a|x': e(T - DAY, { box: 0, due: T - DAY }), 'b|x': late });
  assert.deepEqual(mixed, out);
});

test('verbs the app does not know, pattern keys and odd keys are left alone', () => {
  const stats = { 'disparu|x': e(T), '~ancien|x': e(T), 'sansbarre': e(T), '|x': e(T), '~p1|x': e(T) };
  assert.equal(rekey(stats), stats);
  const out = rekey({ ...stats, 'a|y': e(T) });
  assert.deepEqual(Object.keys(out), ['disparu|x', 'sansbarre', '|x', '~ancien|x', '~p1|x', '~p1|y'].sort());
  assert.deepEqual(out['disparu|x'], e(T));
});

test('legacy entries: no `last` (derived), no schedule (left for migrate)', () => {
  // Saved before `last` existed: derived from the schedule, as merge() does.
  const out = rekey({
    'a|x': { seen: 2, right: 2, streak: 2, box: 2, due: T + 3 * DAY, first: T - 9 * DAY },
    'b|x': { seen: 1, right: 0, streak: 0, box: 0, due: T - DAY },
  });
  assert.deepEqual(out['~p1|x'], { seen: 3, right: 2, streak: 0, box: 0, due: T - DAY, first: T - 9 * DAY, last: T });
  // Saved before spaced repetition: no schedule to combine; the streak is the shortest.
  assert.deepEqual(rekey({ 'a|x': { seen: 5, right: 4, streak: 2 }, 'b|x': { seen: 3, right: 1, streak: 0 } }),
    { '~p1|x': { seen: 8, right: 5, streak: 0, last: 0 } });
  // One with a schedule, one without: the schedule there is, the shortest streak.
  const half = rekey({ 'a|x': { seen: 5, right: 4, streak: 0 }, 'b|x': e(T, { streak: 3, box: 3, due: T + 7 * DAY }) })['~p1|x'];
  assert.deepEqual([half.box, half.due, half.streak, half.last], [3, T + 7 * DAY, 0, T]);
});

test('sentence cursor n: the largest of all entries, absorbed or not', () => {
  // Absorbed entries.
  assert.equal(rekey({ 'a|x': e(T, { n: 3 }), 'b|x': e(T - DAY, { n: 7 }), 'c|x': e(T - 2 * DAY) })['~p1|x'].n, 7);
  // An entry too old to be absorbed still moves the cursor forward, as in merge().
  const kept = e(T, { n: 2 });
  assert.deepEqual(rekey({ '~p1|x': kept, 'a|x': e(T - DAY, { n: 9 }) }), { '~p1|x': { ...kept, n: 9 } });
  // No cursor anywhere: no `n` field.
  assert.equal('n' in rekey({ 'a|x': e(T), 'b|x': e(T) })['~p1|x'], false);
});

test('cleared entries (cursor stubs) keep only their cursor', () => {
  const stub = (n) => ({ seen: 0, right: 0, streak: 0, last: 0, n });
  assert.deepEqual(rekey({ 'a|x': stub(4), 'b|x': stub(6) }), { '~p1|x': stub(6) });
  // A stub under the pattern key does not block an answered verb entry, even one with last = 0.
  assert.deepEqual(rekey({ '~p1|x': stub(2), 'a|x': { seen: 3, right: 2, streak: 1 } }),
    { '~p1|x': { seen: 3, right: 2, streak: 1, last: 0, n: 2 } });
  // A verb stub next to an answered pattern entry only contributes its cursor.
  assert.deepEqual(rekey({ '~p1|x': e(T), 'a|x': stub(5) }), { '~p1|x': { ...e(T), n: 5 } });
});

test('the output passes sanitize unchanged', () => {
  const out = rekey({
    'a|x': e(T, { n: 2 }), 'b|x': e(T - DAY, { box: 0, due: T - DAY }), 'c|y': { seen: 1, right: 1, streak: 1 },
    'd|x': { seen: 0, right: 0, streak: 0, last: 0, n: 3 },
  });
  assert.deepEqual(sanitize({ stats: out }).stats, out);
});

// --- with merge(): keys are opaque there, so the move runs on its result ---

const state = (stats, o = {}) => ({ off: { verbs: [], forms: [] }, offAt: 0, resetAt: 0, stats, ...o });
const mergeRekeyed = (x, y) => rekeyState(merge(x, y), patternOf);

test('old keys arriving through a merge are folded in and do not linger', () => {
  const mine = state({ '~p1|x': e(T, { box: 3, due: T + 7 * DAY }), '~p2|x': e(T) });
  const oldDevice = state({ 'a|x': e(T - 3 * DAY), 'b|x': e(T + DAY, { box: 0, due: T + DAY }), 'd|x': e(T - DAY) });
  const merged = mergeRekeyed(mine, oldDevice);
  assert.deepEqual(Object.keys(merged.stats), ['~p1|x', '~p2|x']);
  // b was answered (wrongly) after my last answer for the pattern: relearning.
  assert.equal(merged.stats['~p1|x'].box, 0);
  assert.equal(merged.stats['~p1|x'].last, T + DAY);
  // d was answered before mine: mine stands.
  assert.deepEqual(merged.stats['~p2|x'], mine.stats['~p2|x']);
  // The old device syncs the same entries again and again: a fixed point.
  assert.deepEqual(mergeRekeyed(merged, oldDevice), merged);
  assert.deepEqual(mergeRekeyed(oldDevice, merged), merged);
  assert.deepEqual(mergeRekeyed(merged, merged), merged);
});

test('a reset voids old-key answers before they can be moved; their cursors survive', () => {
  const cleared = state({}, { resetAt: T });
  const oldDevice = state({ 'a|x': e(T - DAY, { n: 4 }), 'b|x': e(T - 2 * DAY), 'c|x': e(T + DAY) });
  const merged = mergeRekeyed(cleared, oldDevice);
  // Only c was answered after the clear; a leaves its cursor.
  assert.deepEqual(merged.stats, { '~p1|x': { ...e(T + DAY), n: 4 } });
  assert.equal(merged.resetAt, T);
  // Nothing answered after the clear: no answers come back.
  const voided = mergeRekeyed(state({}, { resetAt: T + 9 * DAY }), oldDevice);
  assert.deepEqual(voided.stats, { '~p1|x': { seen: 0, right: 0, streak: 0, last: 0, n: 4 } });
});

test('rekeyState keeps the rest of the state and returns it as is when nothing moves', () => {
  const s = state({ '~p1|x': e(T) }, { off: { verbs: ['a'], forms: ['y'] }, offAt: 5, resetAt: 3 });
  assert.equal(rekeyState(s, patternOf), s);
  const moved = rekeyState({ ...s, stats: { 'a|x': e(T) } }, patternOf);
  assert.deepEqual({ ...moved, stats: null }, { ...s, stats: null });
  assert.deepEqual(moved.stats, { '~p1|x': e(T) });
});

// --- with the real verbs and the store ---

test('real data: twenty plain -er verbs collapse into one item per form; irregular verbs just move', () => {
  const patterns = createPatterns({ verbs: VERBS, models: PATTERN_MODELS, alone: PATTERN_ALONE, simpleFormIds: SIMPLE_FORM_IDS });
  const legacy = {};
  for (const v of VERBS) legacy[`${v.inf}|ind.present`] = e(T - DAY);
  legacy['trouver|ind.present'] = e(T, { box: 0, due: T, streak: 0 });
  const store = createStore({ getItem: () => JSON.stringify({ stats: legacy }), setItem() {} });
  const out = rekeyStats(store.loadStats(), patterns.of);
  assert.equal(Object.keys(out).length, patterns.ids.length);
  assert.ok(Object.keys(out).every((k) => k.startsWith('~')));
  assert.equal(out['~parler|ind.present'].seen, 2 * patterns.verbsOf('~parler').length);
  assert.equal(out['~parler|ind.present'].box, 0);
  assert.deepEqual(out['~être|ind.present'], e(T - DAY));
  assert.deepEqual(out['~passer|ind.present'], e(T - DAY));
  // Saved and loaded again: stable.
  store.saveStats(out);
  assert.deepEqual(rekeyStats(store.loadStats(), patterns.of), out);
});
