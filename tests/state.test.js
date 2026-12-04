import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge, sanitize, clearedStats } from '../js/core/state.js';
import { record, advanceCursor, migrate } from '../js/core/scheduler.js';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();
const EMPTY = { off: { verbs: [], forms: [] }, offAt: 0, resetAt: 0, stats: {} };
const e = (last, extra = {}) => ({ seen: 2, right: 1, streak: 1, last, ...extra });
const state = (over = {}) => ({ ...EMPTY, ...over });

// A varied set of states: fresh, legacy, reset, ties, conflicting selections.
const SAMPLES = [
  EMPTY,
  state({ stats: { 'a|x': e(100), 'a|y': e(300, { n: 2 }) }, off: { verbs: ['être'], forms: [] }, offAt: 50 }),
  state({ stats: { 'a|x': e(200, { seen: 9, right: 9, n: 5 }), 'b|x': e(150) }, off: { verbs: ['aller'], forms: ['ind.pc'] }, offAt: 70 }),
  state({ resetAt: 180, stats: { 'a|y': e(400), 'c|x': e(500, { n: 1 }) } }),
  // same `last` as sample 1 for a|x but different counters: needs the tie-break
  state({ stats: { 'a|x': e(100, { seen: 4, right: 4, streak: 4, n: 7 }) }, off: { verbs: ['avoir'], forms: [] }, offAt: 50 }),
  // legacy: no `last`, one with a schedule, one without; selection never stamped
  state({ stats: { 'a|x': { seen: 3, right: 3, streak: 3, box: 3, due: 120 + 7 * DAY, first: 10 }, 'd|x': { seen: 1, right: 0, streak: 0 } }, off: { verbs: ['voir'], forms: [] } }),
  state({ resetAt: 450, off: { verbs: [], forms: ['ind.pres'] }, offAt: 70 }),
  // tie on `last` and counters, differing only in optional fields (one absent on each side)
  state({ stats: { 'a|x': e(100, { first: 50 }), 'a|y': e(300, { box: 1, due: 900 }), 'b|x': e(150, { first: 20 }) } }),
  state({ stats: { 'a|x': e(100), 'a|y': e(300, { first: 10 }), 'b|x': e(150, { box: 2, due: 800 }) } }),
  { off: 'x', offAt: -1, resetAt: 'never', stats: { 'a|x': e(250), junk: 5, bad: { seen: 1, right: 2 } } },
];

test('merge is commutative, down to the serialised form', () => {
  for (const a of SAMPLES) for (const b of SAMPLES) {
    assert.deepEqual(merge(a, b), merge(b, a));
    assert.equal(JSON.stringify(merge(a, b)), JSON.stringify(merge(b, a)));
  }
});

test('merge is associative', () => {
  for (const a of SAMPLES) for (const b of SAMPLES) for (const c of SAMPLES) {
    assert.deepEqual(merge(merge(a, b), c), merge(a, merge(b, c)));
  }
});

test('merge is idempotent', () => {
  for (const a of SAMPLES) {
    const m = merge(a, a);
    assert.deepEqual(merge(m, m), m);
    assert.deepEqual(merge(m, a), m);
    for (const b of SAMPLES) {
      const ab = merge(a, b);
      assert.deepEqual(merge(ab, b), ab); // syncing again changes nothing
      assert.deepEqual(merge(ab, a), ab);
    }
  }
});

test('merge with empty keeps the state (in normal form)', () => {
  for (const a of SAMPLES) {
    assert.deepEqual(merge(a, EMPTY), merge(a, a));
    assert.deepEqual(merge(a, null), merge(a, a));
  }
  const a = state({ resetAt: 5, offAt: 6, off: { verbs: ['être'], forms: ['ind.pc'] }, stats: { 'a|x': e(100, { n: 2 }) } });
  assert.deepEqual(merge(a, EMPTY), a);
  assert.deepEqual(merge(EMPTY, EMPTY), EMPTY);
});

test('the entry answered last wins as a whole; counters are not summed', () => {
  const older = { seen: 10, right: 9, streak: 4, box: 4, due: 100 + 14 * DAY, first: 1, last: 100 };
  const newer = { seen: 3, right: 1, streak: 0, box: 0, due: 200, first: 50, last: 200 };
  const m = merge(state({ stats: { 'a|x': older, 'only|a': e(5) } }), state({ stats: { 'a|x': newer, 'only|b': e(6) } }));
  assert.deepEqual(m.stats, { 'a|x': newer, 'only|a': e(5), 'only|b': e(6) });
});

test('equal `last`: one deterministic winner, not a blend', () => {
  const x = e(100, { seen: 4, right: 1 });
  const y = e(100, { seen: 3, right: 3 });
  const m = merge(state({ stats: { k: x } }), state({ stats: { k: y } }));
  assert.deepEqual(m.stats.k, x);
  assert.deepEqual(merge(state({ stats: { k: y } }), state({ stats: { k: x } })).stats.k, x);
});

test('equal `last` and counters: entries missing the same optional fields still have one winner', () => {
  const x = e(100, { first: 50 }); // no box / due on either side
  const y = e(100);
  for (const m of [merge(state({ stats: { k: x } }), state({ stats: { k: y } })), merge(state({ stats: { k: y } }), state({ stats: { k: x } }))]) {
    assert.deepEqual(m.stats.k, x);
  }
  const p = e(100, { box: 1, due: 500 });
  const q = e(100, { box: 1, due: 400, first: 5 });
  assert.deepEqual(merge(state({ stats: { k: p } }), state({ stats: { k: q } })).stats.k, p);
  assert.deepEqual(merge(state({ stats: { k: q } }), state({ stats: { k: p } })).stats.k, p);
});

test('cursor is the max of both sides, whichever entry wins', () => {
  const a = state({ stats: { k: e(100, { n: 7 }), j: e(100), i: e(1) } });
  const b = state({ stats: { k: e(200, { n: 2 }), j: e(200, { n: 4 }), i: e(2) } });
  const m = merge(a, b);
  assert.deepEqual(m.stats.k, e(200, { n: 7 }));
  assert.deepEqual(m.stats.j, e(200, { n: 4 }));
  assert.equal('n' in m.stats.i, false);
  // a cursor advanced before any answer survives against an answered entry
  const c = state({ stats: advanceCursor(advanceCursor({}, 'k'), 'k') });
  assert.equal(merge(c, b).stats.k.n, 2);
  assert.equal(merge(c, state({ stats: { k: e(200) } })).stats.k.n, 2);
});

test('a reset propagates in both directions and keeps later answers', () => {
  const answered = state({ stats: { old: e(100, { n: 9 }), at: e(300), later: e(301, { n: 1 }) } });
  const cleared = state({ resetAt: 300 });
  const gone = { seen: 0, right: 0, streak: 0, last: 0, n: 9 }; // only the cursor is left
  for (const m of [merge(answered, cleared), merge(cleared, answered)]) {
    assert.equal(m.resetAt, 300);
    assert.deepEqual(m.stats, { old: gone, later: e(301, { n: 1 }) });
  }
  // the later of two resets counts, and it also clears the side that carried the earlier one
  const a = state({ resetAt: 100, stats: { k: e(150), j: e(450) } });
  const b = state({ resetAt: 400, stats: { k: e(120) } });
  assert.deepEqual(merge(a, b), state({ resetAt: 400, stats: { j: e(450) } }));
  // a cleared answer cannot win, but its cursor still counts
  const c = state({ stats: { k: e(100, { n: 9 }) } });
  const d = state({ resetAt: 200, stats: { k: e(250, { n: 1 }) } });
  assert.deepEqual(merge(c, d).stats.k, e(250, { n: 9 }));
});

test('clearedStats: answers go, cursors stay; same result as a merged reset', () => {
  const stats = { k: e(100, { n: 3 }), j: e(100), i: { seen: 0, right: 0, streak: 0, n: 1 } };
  const want = { k: { seen: 0, right: 0, streak: 0, last: 0, n: 3 }, i: { seen: 0, right: 0, streak: 0, last: 0, n: 1 } };
  assert.deepEqual(clearedStats(stats), want);
  assert.deepEqual(clearedStats(want), want);
  assert.deepEqual(clearedStats(null), {});
  assert.deepEqual(merge(state({ stats }), state({ resetAt: 500 })).stats, want);
});

test('without a reset nothing is dropped, even entries with last = 0', () => {
  const m = merge(state({ stats: { k: { seen: 1, right: 0, streak: 0 } } }), EMPTY);
  assert.deepEqual(m.stats, { k: { seen: 1, right: 0, streak: 0, last: 0 } });
});

test('selection: the later save wins as a whole', () => {
  const a = state({ off: { verbs: ['être'], forms: ['ind.pc'] }, offAt: 100 });
  const b = state({ off: { verbs: ['aller'], forms: [] }, offAt: 200 });
  for (const m of [merge(a, b), merge(b, a)]) {
    assert.deepEqual(m.off, { verbs: ['aller'], forms: [] });
    assert.equal(m.offAt, 200);
  }
  // re-enabling everything later is a real choice and wins too
  assert.deepEqual(merge(a, state({ offAt: 300 })).off, { verbs: [], forms: [] });
});

test('selection with equal stamps (first sync of unstamped devices): union of what is off', () => {
  const a = state({ off: { verbs: ['être', 'aller'], forms: [] } });
  const b = state({ off: { verbs: ['aller', 'avoir'], forms: ['ind.pc'] } });
  assert.deepEqual(merge(a, b).off, { verbs: ['aller', 'avoir', 'être'], forms: ['ind.pc'] });
  assert.deepEqual(merge(a, EMPTY).off, { verbs: ['aller', 'être'], forms: [] });
});

test('stats keys are opaque', () => {
  const keys = ['aller|ind.pc', 'p:3|ind.pres', 'no-separator', '', 'a|b|c', 'été|ü'];
  const a = state({ stats: Object.fromEntries(keys.map((k) => [k, e(100)])) });
  const b = state({ stats: Object.fromEntries(keys.map((k) => [k, e(200, { n: 1 })])) });
  assert.deepEqual(merge(a, b).stats, b.stats);
});

test('malformed input never throws and merges as empty or sanitised', () => {
  const junk = [null, undefined, 42, 'x', [], { stats: [] }, { off: 5, stats: { k: null } },
    { resetAt: NaN, offAt: Infinity }, { resetAt: -5 }, JSON.parse('{"stats":{"__proto__":{"seen":1,"right":1}}}')];
  for (const a of junk) for (const b of junk) assert.deepEqual(merge(a, b), EMPTY);
  const good = state({ stats: { k: e(100) } });
  for (const a of junk) assert.deepEqual(merge(a, good), good);
  const m = merge({ stats: { k: { seen: 2, right: 1, last: 'x', n: -3, box: 9, due: 'soon' }, bad: { seen: 1, right: 2 } } }, good);
  assert.deepEqual(m.stats.k, e(100));
  assert.deepEqual(sanitize({ offAt: '5', resetAt: 7.5 }), state({ resetAt: 7.5 }));
});

test('legacy entries without `last` lose to a real answer but are not dropped', () => {
  // Device A was last used long ago (schedule from then); device B answered recently.
  const legacy = { seen: 6, right: 6, streak: 5, box: 5, due: T0 + 30 * DAY, first: T0 - 90 * DAY };
  const recent = record({}, 'aller', 'ind.pc', false, T0 + DAY)['aller|ind.pc'];
  const a = state({ stats: { 'aller|ind.pc': legacy, 'être|ind.pc': legacy, 'old|x': { seen: 1, right: 1, streak: 1 } } });
  const b = state({ stats: { 'aller|ind.pc': recent } });
  const m = merge(a, b);
  assert.deepEqual(m.stats['aller|ind.pc'], recent);
  assert.deepEqual(m.stats['être|ind.pc'], { ...legacy, last: T0 });
  assert.equal(m.stats['old|x'].last, 0);
  // Migrating the legacy device "now" (months later) must not make it win.
  const migrated = state({ stats: migrate(a.stats, T0 + 200 * DAY) });
  assert.deepEqual(merge(migrated, b).stats['aller|ind.pc'], recent);
  // and merging before or after migration gives the same answer times
  assert.equal(merge(migrated, b).stats['être|ind.pc'].last, T0);
});

test('merge does not mutate its arguments', () => {
  const a = state({ off: { verbs: ['b', 'a'], forms: [] }, stats: { k: e(100, { n: 1 }) } });
  const b = state({ resetAt: 50, stats: { k: e(200) } });
  const before = JSON.stringify([a, b]);
  merge(a, b);
  assert.equal(JSON.stringify([a, b]), before);
});
