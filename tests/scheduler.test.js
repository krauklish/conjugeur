import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairKey, record, weight, pick, summary, weakest, migrate, dueCount, lastOf, advanceCursor, NEW_PER_DAY } from '../js/core/scheduler.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('pairKey', () => assert.equal(pairKey('aller', 'ind.pc'), 'aller|ind.pc'));

const core = ({ seen, right, streak }) => ({ seen, right, streak });

test('record: new key, right/wrong, streak reset, immutability', () => {
  const s0 = {};
  const s1 = record(s0, 'aller', 'ind.pc', true);
  assert.deepEqual(s0, {});
  assert.deepEqual(core(s1['aller|ind.pc']), { seen: 1, right: 1, streak: 1 });
  const s2 = record(s1, 'aller', 'ind.pc', true);
  assert.deepEqual(core(s2['aller|ind.pc']), { seen: 2, right: 2, streak: 2 });
  assert.deepEqual(core(s1['aller|ind.pc']), { seen: 1, right: 1, streak: 1 });
  const s3 = record(s2, 'aller', 'ind.pc', false);
  assert.deepEqual(core(s3['aller|ind.pc']), { seen: 3, right: 2, streak: 0 });
  const s4 = record(s3, 'être', 'ind.pres', false);
  assert.deepEqual(core(s4['être|ind.pres']), { seen: 1, right: 0, streak: 0 });
  assert.deepEqual(s4['aller|ind.pc'], s3['aller|ind.pc']);
});

test('weight: weak > unseen > strong; streak halves', () => {
  const unseen = weight(undefined);
  assert.equal(unseen, 3);
  const weak = weight({ seen: 6, right: 1, streak: 0 });
  const strong = weight({ seen: 6, right: 6, streak: 2 });
  assert.ok(weak > unseen && unseen > strong && strong > 0);
  const e = { seen: 6, right: 5, streak: 2 };
  assert.equal(weight({ ...e, streak: 3 }), weight(e) / 2);
});

const sel = { verbs: ['a', 'b'], forms: ['x', 'y'] };

test('pick: deterministic with stubbed random', () => {
  assert.deepEqual(pick(sel, {}, { random: () => 0 }), { verb: 'a', formId: 'x' });
  assert.deepEqual(pick(sel, {}, { random: () => 0.999 }), { verb: 'b', formId: 'y' });
  assert.deepEqual(pick(sel, {}, { random: () => 0.3 }), { verb: 'a', formId: 'y' });
  assert.deepEqual(pick(sel, {}, { random: () => 0.3 }), pick(sel, {}, { random: () => 0.3 }));
});

test('pick: avoid', () => {
  const avoid = { verb: 'a', formId: 'x' };
  for (const r of [0, 0.25, 0.5, 0.99]) {
    assert.notDeepEqual(pick(sel, {}, { random: () => r, avoid }), avoid);
  }
  const one = { verbs: ['a'], forms: ['x'] };
  assert.deepEqual(pick(one, {}, { random: () => 0.5, avoid }), avoid);
  // only remaining available pair is the avoided one
  assert.deepEqual(pick(sel, {}, { avoid, isAvailable: (v, f) => v === 'a' && f === 'x' }), avoid);
});

test('pick: isAvailable and empty', () => {
  const rnd = mulberry32(1);
  for (let i = 0; i < 50; i++) {
    assert.equal(pick(sel, {}, { random: rnd, isAvailable: (v) => v === 'b' }).verb, 'b');
  }
  assert.equal(pick({ verbs: [], forms: ['x'] }, {}), null);
  assert.equal(pick(sel, {}, { isAvailable: () => false }), null);
});

test('pick: weak pair drawn clearly more often than mastered one', () => {
  const s = {
    'a|x': { seen: 10, right: 2, streak: 0 },
    'b|x': { seen: 10, right: 10, streak: 10 },
  };
  const rnd = mulberry32(42);
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 5000; i++) counts[pick({ verbs: ['a', 'b'], forms: ['x'] }, s, { random: rnd }).verb]++;
  assert.ok(counts.b > 0, 'mastered still appears');
  assert.ok(counts.a > counts.b * 4, JSON.stringify(counts));
});

test('summary', () => {
  const s = { 'a|x': { seen: 4, right: 3, streak: 1 }, 'b|y': { seen: 2, right: 0, streak: 0 }, 'z|x': { seen: 9, right: 9, streak: 9 } };
  const r = summary(s, ['a', 'b'], ['x', 'y']);
  assert.equal(r.total, 6);
  assert.equal(r.right, 3);
  assert.equal(r.rate, 0.5);
  assert.deepEqual(r.pairs.map((p) => [p.verb, p.formId, p.seen, p.right, p.rate]), [
    ['a', 'x', 4, 3, 0.75], ['a', 'y', 0, 0, null], ['b', 'x', 0, 0, null], ['b', 'y', 2, 0, 0],
  ]);
  assert.equal(summary({}, ['a'], ['x']).rate, null);
});

test('weakest: minSeen, ties, n', () => {
  const s = {
    'a|x': { seen: 4, right: 2, streak: 0 }, // 0.5
    'a|y': { seen: 8, right: 4, streak: 0 }, // 0.5, more seen
    'b|x': { seen: 2, right: 0, streak: 0 }, // below minSeen
    'b|y': { seen: 3, right: 3, streak: 3 }, // 1
    'c|x': { seen: 4, right: 2, streak: 0 }, // 0.5 tie with a|x, later
    'c|y': { seen: 5, right: 1, streak: 0 }, // 0.2
  };
  const keys = (l) => l.map((p) => pairKey(p.verb, p.formId));
  assert.deepEqual(keys(weakest(s, ['a', 'b', 'c'], ['x', 'y'])), ['c|y', 'a|y', 'a|x', 'c|x', 'b|y']);
  assert.deepEqual(keys(weakest(s, ['a', 'b', 'c'], ['x', 'y'], 2)), ['c|y', 'a|y']);
  assert.deepEqual(keys(weakest(s, ['a', 'b', 'c'], ['x', 'y'], 10, 2)).includes('b|x'), true);
  assert.deepEqual(weakest({}, ['a'], ['x']), []);
  assert.deepEqual(weakest(s, ['a'], ['x'], 5, 0).length, 1); // minSeen 0 still excludes null rates
});

// --- spaced repetition ---

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();

test('record: box ladder, wrong resets to 0 and is due now', () => {
  let s = record({}, 'a', 'x', true, T0);
  assert.deepEqual(s['a|x'], { seen: 1, right: 1, streak: 1, box: 1, due: T0 + DAY, first: T0, last: T0 });
  s = record(s, 'a', 'x', true, T0 + DAY);
  assert.equal(s['a|x'].box, 2);
  assert.equal(s['a|x'].due, T0 + DAY + 3 * DAY);
  assert.equal(s['a|x'].first, T0);
  for (let i = 0; i < 10; i++) s = record(s, 'a', 'x', true, T0 + 10 * DAY);
  assert.equal(s['a|x'].box, 5);
  assert.equal(s['a|x'].due, T0 + 10 * DAY + 30 * DAY);
  s = record(s, 'a', 'x', false, T0 + 50 * DAY);
  assert.equal(s['a|x'].box, 0);
  assert.equal(s['a|x'].due, T0 + 50 * DAY);
  s = record(s, 'a', 'x', true, T0 + 50 * DAY);
  assert.equal(s['a|x'].box, 1);
});

test('migrate: legacy entries get a schedule from their streak; others untouched', () => {
  const legacy = {
    'a|x': { seen: 5, right: 4, streak: 2 },
    'a|y': { seen: 3, right: 1, streak: 0 },
    'b|x': { seen: 9, right: 9, streak: 9 },
  };
  const m = migrate(legacy, T0);
  assert.deepEqual(m['a|x'], { seen: 5, right: 4, streak: 2, box: 2, due: T0 + 3 * DAY, first: 0, last: 0 });
  assert.equal(m['a|y'].box, 0);
  assert.equal(m['a|y'].due, T0);
  assert.equal(m['b|x'].box, 5);
  assert.equal(m['b|x'].due, T0 + 30 * DAY);
  assert.deepEqual(legacy['a|x'], { seen: 5, right: 4, streak: 2 });
  assert.deepEqual(migrate(m, T0 + 99 * DAY), m);
  assert.deepEqual(migrate({}, T0), {});
});

test('dueCount counts seen, scheduled, due pairs in the selection', () => {
  const s = {
    'a|x': { seen: 1, right: 1, streak: 1, box: 1, due: T0 - 1 },
    'a|y': { seen: 1, right: 1, streak: 1, box: 1, due: T0 + DAY },
    'b|x': { seen: 1, right: 0, streak: 0, box: 0, due: T0 },
    'z|x': { seen: 1, right: 0, streak: 0, box: 0, due: T0 },
  };
  assert.equal(dueCount(s, ['a', 'b'], ['x', 'y'], T0), 2);
  assert.equal(dueCount(s, ['a', 'b'], ['x', 'y'], T0 + DAY), 3);
  assert.equal(dueCount({}, ['a'], ['x'], T0), 0);
});

test('pick: due pairs come first, most overdue first', () => {
  const s = {
    'a|x': { seen: 2, right: 2, streak: 2, box: 2, due: T0 - 1 * DAY, first: T0 - 5 * DAY },
    'a|y': { seen: 2, right: 2, streak: 2, box: 2, due: T0 - 3 * DAY, first: T0 - 5 * DAY },
    'b|x': { seen: 2, right: 2, streak: 2, box: 2, due: T0 + 2 * DAY, first: T0 - 5 * DAY },
    // b|y unseen, but reviews outrank it (random above NEW_MIX)
  };
  for (const r of [0.3, 0.6, 0.99]) {
    assert.deepEqual(pick(sel, s, { now: T0, random: () => r }), { verb: 'a', formId: 'y' });
  }
  // avoiding the most overdue pair yields the next one
  assert.deepEqual(pick(sel, s, { now: T0, random: () => 0.9, avoid: { verb: 'a', formId: 'y' } }), { verb: 'a', formId: 'x' });
});

test('pick: a new pair is sometimes mixed in while reviews are due', () => {
  const s = { 'a|x': { seen: 2, right: 2, streak: 2, box: 2, due: T0 - DAY, first: T0 - 5 * DAY } };
  const one = { verbs: ['a'], forms: ['x', 'y'] };
  assert.deepEqual(pick(one, s, { now: T0, random: () => 0.1 }), { verb: 'a', formId: 'y' });
  assert.deepEqual(pick(one, s, { now: T0, random: () => 0.5 }), { verb: 'a', formId: 'x' });
});

test('pick: nothing due introduces unseen pairs, up to NEW_PER_DAY a day', () => {
  const verbs = Array.from({ length: 20 }, (_, i) => `v${i}`);
  const big = { verbs, forms: ['x'] };
  let s = {};
  const seenToday = new Set();
  for (let i = 0; i < NEW_PER_DAY; i++) {
    const p = pick(big, s, { now: T0, random: () => 0 });
    assert.ok(!seenToday.has(p.verb), 'unseen pair, not a repeat');
    seenToday.add(p.verb);
    s = record(s, p.verb, p.formId, true, T0);
  }
  // quota reached, nothing due: practice among seen pairs only
  const rnd = mulberry32(7);
  for (let i = 0; i < 50; i++) {
    const p = pick(big, s, { now: T0 + 1000, random: rnd });
    assert.ok(seenToday.has(p.verb), `${p.verb} was already seen`);
  }
  // next day: the quota resets and the 1-day reviews are due, so they come first
  const next = pick(big, s, { now: T0 + DAY + 1, random: () => 0.9 });
  assert.ok(seenToday.has(next.verb));
  const intro = pick(big, s, { now: T0 + DAY + 1, random: () => 0.1 });
  assert.ok(!seenToday.has(intro.verb));
});

test('pick: wrong answer is due again right away', () => {
  let s = record({}, 'a', 'x', false, T0);
  s = record(s, 'a', 'y', true, T0);
  const p = pick({ verbs: ['a'], forms: ['x', 'y'] }, s, { now: T0 + 1, random: () => 0.9 });
  assert.deepEqual(p, { verb: 'a', formId: 'x' });
});

test('record stamps `last` and carries the sentence cursor without moving it', () => {
  let s = record({}, 'a', 'x', true, T0);
  assert.equal(s['a|x'].last, T0);
  assert.equal('n' in s['a|x'], false);
  s = advanceCursor(s, 'a|x');
  s = advanceCursor(s, 'a|x');
  assert.equal(s['a|x'].n, 2);
  s = record(s, 'a', 'x', false, T0 + 5);
  assert.equal(s['a|x'].n, 2);
  assert.equal(s['a|x'].last, T0 + 5);
  assert.equal(s['a|x'].first, T0);
});

test('advanceCursor: pure, opaque key, works before the first answer', () => {
  const s0 = {};
  const s1 = advanceCursor(s0, 'pattern:3|ind.pres');
  assert.deepEqual(s0, {});
  assert.deepEqual(s1, { 'pattern:3|ind.pres': { seen: 0, right: 0, streak: 0, n: 1 } });
  assert.equal(advanceCursor(s1, 'pattern:3|ind.pres', 3)['pattern:3|ind.pres'].n, 4);
  // An unanswered item with a cursor is still unseen for the scheduler.
  assert.deepEqual(migrate(s1, T0), s1);
  assert.equal(dueCount(s1, ['pattern:3'], ['ind.pres'], T0), 0);
});

test('lastOf: explicit, else from the schedule, else first, else 0', () => {
  assert.equal(lastOf({ seen: 1, right: 1, streak: 1, last: 42, box: 1, due: T0 + DAY }), 42);
  assert.equal(lastOf({ seen: 2, right: 2, streak: 2, box: 2, due: T0 + 3 * DAY, first: 5 }), T0);
  assert.equal(lastOf({ seen: 5, right: 5, streak: 5, box: 5, due: T0 + 30 * DAY }), T0);
  assert.equal(lastOf({ seen: 1, right: 0, streak: 0, box: 0, due: T0 }), T0);
  assert.equal(lastOf({ seen: 1, right: 0, streak: 0, first: 7 }), 7);
  assert.equal(lastOf({ seen: 1, right: 0, streak: 0 }), 0);
  assert.equal(lastOf({ seen: 1, right: 1, streak: 1, box: 1, due: 5 }), 0); // never negative
  assert.equal(lastOf(undefined), 0);
});

test('migrate: entries without `last` get a derived one, never "now"', () => {
  const NOW = T0 + 200 * DAY;
  const m = migrate({
    'a|x': { seen: 4, right: 4, streak: 4, box: 3, due: T0 + 7 * DAY, first: T0 - DAY }, // scheduled, pre-`last`
    'a|y': { seen: 5, right: 4, streak: 2 }, // pre-schedule
    'a|z': { seen: 1, right: 1, streak: 1, box: 1, due: T0 + DAY, first: T0, last: T0 }, // complete
  }, NOW);
  assert.deepEqual(m['a|x'], { seen: 4, right: 4, streak: 4, box: 3, due: T0 + 7 * DAY, first: T0 - DAY, last: T0 });
  assert.equal(m['a|y'].last, 0);
  assert.equal(m['a|y'].due, NOW + 3 * DAY);
  assert.deepEqual(m['a|z'], { seen: 1, right: 1, streak: 1, box: 1, due: T0 + DAY, first: T0, last: T0 });
  assert.deepEqual(migrate(m, NOW + DAY), m);
});
