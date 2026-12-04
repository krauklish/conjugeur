import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/core/store.js';

const KEY = 'conjugeur.v1';
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    raw: m,
  };
}
const V = ['aller', 'être', 'avoir'];
const F = ['ind.pres', 'ind.pc'];

test('round-trip selection and stats across instances', () => {
  const st = memStorage();
  const s1 = createStore(st);
  assert.deepEqual(s1.loadSelection(V, F), { verbs: V, forms: F });
  assert.deepEqual(s1.loadStats(), {});
  s1.saveSelection({ verbs: ['avoir', 'aller'], forms: ['ind.pc'] }, V, F);
  s1.saveStats({ 'aller|ind.pc': { seen: 3, right: 2, streak: 1 } });
  const s2 = createStore(st);
  assert.deepEqual(s2.loadSelection(V, F), { verbs: ['aller', 'avoir'], forms: ['ind.pc'] });
  assert.deepEqual(s2.loadStats(), { 'aller|ind.pc': { seen: 3, right: 2, streak: 1 } });
  assert.deepEqual(JSON.parse(st.raw.get(KEY)).off, { verbs: ['être'], forms: ['ind.pres'] });
});

test('off semantics: new verb appears selected; unknown ids ignored; order preserved', () => {
  const st = memStorage({ [KEY]: JSON.stringify({ off: { verbs: ['être', 'ghost'], forms: [] }, stats: {} }) });
  const s = createStore(st);
  assert.deepEqual(s.loadSelection(['venir', ...V], F).verbs, ['venir', 'aller', 'avoir']);
  s.saveSelection({ verbs: ['avoir', 'nope'], forms: F }, V, F);
  assert.deepEqual(createStore(st).loadSelection(V, F).verbs, ['avoir']);
});

test('saving one part keeps the other; clearStats keeps selection', () => {
  const st = memStorage();
  const s = createStore(st);
  s.saveStats({ 'a|x': { seen: 1, right: 1, streak: 1 } });
  s.saveSelection({ verbs: ['aller'], forms: F }, V, F);
  assert.deepEqual(createStore(st).loadStats(), { 'a|x': { seen: 1, right: 1, streak: 1 } });
  s.saveStats({ 'b|x': { seen: 2, right: 0, streak: 0 } });
  assert.deepEqual(createStore(st).loadSelection(V, F).verbs, ['aller']);
  s.clearStats();
  const fresh = createStore(st);
  assert.deepEqual(fresh.loadStats(), {});
  assert.deepEqual(fresh.loadSelection(V, F).verbs, ['aller']);
});

test('corrupt JSON and wrong types behave as empty', () => {
  for (const bad of ['{not json', 'null', '42', '[]', JSON.stringify({ off: 'x', stats: [] }), JSON.stringify({ off: { verbs: 'aller', forms: [1, 'ind.pc'] } })]) {
    const s = createStore(memStorage({ [KEY]: bad }));
    const sel = s.loadSelection(V, F);
    assert.deepEqual(sel.verbs, V);
    assert.deepEqual(s.loadStats(), {});
    s.saveStats({ 'a|x': { seen: 1, right: 0, streak: 0 } });
    assert.deepEqual(s.loadStats(), { 'a|x': { seen: 1, right: 0, streak: 0 } });
  }
});

test('throwing storage: never throws, works in memory', () => {
  const boom = () => { throw new Error('blocked'); };
  const s = createStore({ getItem: boom, setItem: boom, removeItem: boom });
  assert.deepEqual(s.loadSelection(V, F), { verbs: V, forms: F });
  s.saveSelection({ verbs: ['aller'], forms: F }, V, F);
  s.saveStats({ 'a|x': { seen: 2, right: 1, streak: 0 } });
  assert.deepEqual(s.loadSelection(V, F).verbs, ['aller']);
  assert.deepEqual(s.loadStats(), { 'a|x': { seen: 2, right: 1, streak: 0 } });
  s.clearStats();
  assert.deepEqual(s.loadStats(), {});
});

test('createStore(undefined) works in memory', () => {
  const s = createStore(undefined);
  s.saveSelection({ verbs: ['être'], forms: ['ind.pc'] }, V, F);
  assert.deepEqual(s.loadSelection(V, F), { verbs: ['être'], forms: ['ind.pc'] });
  s.saveStats({ 'a|x': { seen: 1, right: 1, streak: 1 } });
  assert.equal(s.loadStats()['a|x'].seen, 1);
});

test('loadStats sanitises entries and returns a copy', () => {
  const stats = {
    ok: { seen: 3, right: 2, streak: 1 },
    noStreak: { seen: 3, right: 2 },
    tooRight: { seen: 1, right: 2, streak: 0 },
    neg: { seen: -1, right: 0, streak: 0 },
    frac: { seen: 1.5, right: 0, streak: 0 },
    str: { seen: '3', right: 1, streak: 0 },
    notObj: 5,
    nul: null,
  };
  const s = createStore(memStorage({ [KEY]: JSON.stringify({ stats }) }));
  const got = s.loadStats();
  assert.deepEqual(got, { ok: { seen: 3, right: 2, streak: 1 }, noStreak: { seen: 3, right: 2, streak: 0 } });
  got.ok.seen = 99;
  assert.equal(s.loadStats().ok.seen, 3);
});

test('stats keep a well-formed schedule and drop a malformed one', () => {
  const st = memStorage();
  const s = createStore(st);
  s.saveStats({
    'a|x': { seen: 2, right: 2, streak: 2, box: 2, due: 1000, first: 500 },
    'a|y': { seen: 2, right: 2, streak: 2, box: 9, due: 'soon', first: 'x' },
  });
  assert.deepEqual(createStore(st).loadStats(), {
    'a|x': { seen: 2, right: 2, streak: 2, box: 2, due: 1000, first: 500 },
    'a|y': { seen: 2, right: 2, streak: 2 },
  });
});

test('legacy saved data loads unchanged; new fields default to 0', () => {
  const saved = { off: { verbs: ['être'], forms: [] }, stats: { 'aller|ind.pc': { seen: 3, right: 2, streak: 1, box: 1, due: 1000, first: 500 } } };
  const s = createStore(memStorage({ [KEY]: JSON.stringify(saved) }));
  assert.deepEqual(s.loadStats(), saved.stats);
  assert.deepEqual(s.loadSelection(V, F).verbs, ['aller', 'avoir']);
  assert.deepEqual(s.loadState(), { ...saved, offAt: 0, resetAt: 0 });
});

test('stats round-trip `last` and the cursor `n`; malformed ones are dropped', () => {
  const st = memStorage();
  createStore(st).saveStats({
    'a|x': { seen: 2, right: 1, streak: 0, last: 1234, n: 3 },
    'a|y': { seen: 2, right: 1, streak: 0, last: -5, n: 0 },
    'a|z': { seen: 2, right: 1, streak: 0, last: 'x', n: 1.5 },
    'a|w': { seen: 0, right: 0, streak: 0, n: 2 },
  });
  assert.deepEqual(createStore(st).loadStats(), {
    'a|x': { seen: 2, right: 1, streak: 0, last: 1234, n: 3 },
    'a|y': { seen: 2, right: 1, streak: 0 },
    'a|z': { seen: 2, right: 1, streak: 0 },
    'a|w': { seen: 0, right: 0, streak: 0, n: 2 },
  });
});

test('saveSelection stamps offAt; clearStats stamps resetAt and never moves it back', () => {
  const st = memStorage();
  const s = createStore(st);
  s.saveSelection({ verbs: ['aller'], forms: F }, V, F, 111);
  s.saveStats({ 'a|x': { seen: 1, right: 1, streak: 1, last: 100 } });
  s.clearStats(222);
  assert.deepEqual(createStore(st).loadState(), {
    off: { verbs: ['être', 'avoir'], forms: [] }, offAt: 111, resetAt: 222, stats: {},
  });
  s.clearStats(50);
  assert.equal(createStore(st).loadState().resetAt, 222);
  // cursors survive a clear, answers do not
  s.saveStats({ 'a|x': { seen: 1, right: 1, streak: 1, last: 250, n: 4 }, 'a|y': { seen: 1, right: 1, streak: 1, last: 250 } });
  s.clearStats(260);
  assert.deepEqual(createStore(st).loadStats(), { 'a|x': { seen: 0, right: 0, streak: 0, last: 0, n: 4 } });
  s.saveStats({});
  s.saveSelection({ verbs: V, forms: F }, V, F);
  assert.ok(s.loadState().offAt > 111);
  s.saveStats({ 'a|x': { seen: 1, right: 1, streak: 1, last: 300 } });
  assert.equal(createStore(st).loadState().resetAt, 260); // saving stats keeps the stamps
});

test('loadState returns a copy; replaceState sanitises, persists and feeds the loaders', () => {
  const st = memStorage();
  const s = createStore(st);
  s.loadState().stats.x = { seen: 1, right: 1, streak: 1 };
  assert.deepEqual(s.loadStats(), {});
  s.replaceState({
    off: { verbs: ['être', 7], forms: 'nope' }, offAt: 10, resetAt: 'yesterday',
    stats: { 'a|x': { seen: 2, right: 2, streak: 2, last: 9, n: 1 }, bad: { seen: -1 } }, extra: true,
  });
  const want = {
    off: { verbs: ['être'], forms: [] }, offAt: 10, resetAt: 0,
    stats: { 'a|x': { seen: 2, right: 2, streak: 2, last: 9, n: 1 } },
  };
  assert.deepEqual(s.loadState(), want);
  assert.deepEqual(JSON.parse(st.raw.get(KEY)), want);
  assert.deepEqual(createStore(st).loadSelection(V, F).verbs, ['aller', 'avoir']);
  for (const junk of [null, undefined, 42, 'x', []]) {
    s.replaceState(junk);
    assert.deepEqual(s.loadState(), { off: { verbs: [], forms: [] }, offAt: 0, resetAt: 0, stats: {} });
  }
});

test('throwing storage: loadState / replaceState never throw, work in memory', () => {
  const boom = () => { throw new Error('blocked'); };
  const s = createStore({ getItem: boom, setItem: boom, removeItem: boom });
  assert.deepEqual(s.loadState(), { off: { verbs: [], forms: [] }, offAt: 0, resetAt: 0, stats: {} });
  s.replaceState({ resetAt: 5, stats: { 'a|x': { seen: 1, right: 0, streak: 0, last: 6 } } });
  assert.equal(s.loadState().resetAt, 5);
  assert.deepEqual(s.loadStats(), { 'a|x': { seen: 1, right: 0, streak: 0, last: 6 } });
});
