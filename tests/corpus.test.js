import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERBS } from '../js/data/verbs.js';
import { SIMPLE_FORM_IDS } from '../js/data/forms.js';
import { PATTERN_MODELS, PATTERN_ALONE } from '../js/data/patterns.js';
import { createPatterns } from '../js/core/patterns.js';
import { createCorpus } from '../js/core/corpus.js';
import { createChecker } from '../js/core/checker.js';
import { pairKey, advanceCursor, record } from '../js/core/scheduler.js';
import { drawExercise } from '../js/ui/practice.js';

const PACKS = [
  { pattern: '~parler', forms: {
    'ind.pc': [
      { t: 'Hier, nous ___ de toi.', v: 'parler', p: 3, n: 'p', c: '« Hier » : action terminée → passé composé' },
      { t: "Ce matin, j'___ le vélo.", v: 'réparer', p: 0, n: 's', c: '« Ce matin » : action terminée → passé composé' },
      { t: 'Lundi, elle ___ du pain.', v: 'couper', p: 2, g: 'f', n: 's', c: '« Lundi » : action terminée → passé composé' },
      { t: 'Samedi, tu ___ à Léa.', v: 'parler', p: 1, n: 's', c: '« Samedi » : action terminée → passé composé' },
    ],
    'ind.futur': [],
  } },
  { pattern: '~partir', forms: {
    'ind.pc': [
      { t: 'Hier, on ___ tôt.', v: 'partir', p: 2, c: '« Hier » : action terminée → passé composé' },
      { t: 'Hier, elles ___ tôt.', v: 'partir', p: 5, g: 'f', n: 'p', c: '« Hier » : action terminée → passé composé' },
      { t: 'Hier, vous ___ tôt.', v: 'partir', p: 4, c: '« Hier » : action terminée → passé composé' },
    ],
  } },
];
const corpus = createCorpus({ packs: PACKS, verbs: VERBS });
const all = () => true;

test('has, hasVerb and size describe an item; an empty list is no corpus', () => {
  assert.equal(corpus.has('~parler', 'ind.pc'), true);
  assert.equal(corpus.has('~parler', 'ind.futur'), false);
  assert.equal(corpus.has('~être', 'ind.pc'), false);
  assert.equal(corpus.size('~parler', 'ind.pc'), 4);
  assert.equal(corpus.hasVerb('couper', '~parler', 'ind.pc'), true);
  assert.equal(corpus.hasVerb('louer', '~parler', 'ind.pc'), false);
});

test('next walks the item in order and starts again after the last sentence', () => {
  const seen = [];
  let cursor = 0;
  for (let i = 0; i < 9; i++) {
    const hit = corpus.next('~parler', 'ind.pc', cursor, all);
    seen.push(hit.index);
    cursor += hit.advance;
  }
  assert.deepEqual(seen, [0, 1, 2, 3, 0, 1, 2, 3, 0]);
});

test('next skips sentences whose verb is switched off, and the cursor moves past them', () => {
  const on = (v) => v !== 'réparer' && v !== 'couper';
  assert.deepEqual(corpus.next('~parler', 'ind.pc', 0, on), { index: 0, advance: 1 });
  assert.deepEqual(corpus.next('~parler', 'ind.pc', 1, on), { index: 3, advance: 3 });
  assert.deepEqual(corpus.next('~parler', 'ind.pc', 4, on), { index: 0, advance: 1 });
  // Wraps around to find the only selected verb.
  assert.deepEqual(corpus.next('~parler', 'ind.pc', 3, (v) => v === 'couper'), { index: 2, advance: 4 });
});

test('next returns null without a corpus or without a selected verb, and tolerates odd cursors', () => {
  assert.equal(corpus.next('~être', 'ind.pc', 0, all), null);
  assert.equal(corpus.next('~parler', 'ind.pc', 0, () => false), null);
  assert.equal(corpus.next('~parler', 'ind.pc', undefined, all).index, 0);
  assert.equal(corpus.next('~parler', 'ind.pc', -3, all).index, 0);
  assert.equal(corpus.next('~parler', 'ind.pc', 4 * 1000 + 2, all).index, 2);
});

test('build returns an exercise in the generator\'s shape, with computed answers', () => {
  const ex = corpus.build('~parler', 'ind.pc', 1);
  assert.deepEqual(ex, {
    before: "Ce matin, j'", after: ' le vélo.', infinitive: 'réparer', answers: ['ai réparé'],
    cue: '« Ce matin » : action terminée → passé composé', formId: 'ind.pc', person: 0, aux: null,
    ref: { verb: 'réparer', frameId: 'corpus:1', corpus: 1 },
  });
  assert.throws(() => corpus.build('~parler', 'ind.pc', 99));
});

test('unknown gender or number accepts every agreeing participle', () => {
  assert.deepEqual(corpus.build('~partir', 'ind.pc', 0).answers, ['est parti', 'est partie', 'est partis', 'est parties']);
  assert.deepEqual(corpus.build('~partir', 'ind.pc', 1).answers, ['sont parties']);
  assert.deepEqual(corpus.build('~partir', 'ind.pc', 2).answers.sort(), ['êtes parti', 'êtes partie', 'êtes parties', 'êtes partis']);
});

test('x: the auxiliary of a sentence is passed to the conjugator and shown in the exercise', () => {
  const passer = createCorpus({ verbs: VERBS, packs: [{ pattern: '~passer', forms: { 'ind.pc': [
    { t: 'Hier, mes parents ___ par Lyon.', v: 'passer', p: 5, x: 'être', g: 'f', n: 'p', c: '« par Lyon » : passer par un lieu → passé composé' },
    { t: 'Hier, mes parents ___ trois heures au parc.', v: 'passer', p: 5, x: 'avoir', c: '« trois heures » : passer du temps → passé composé' },
  ] } }] });
  const a = passer.build('~passer', 'ind.pc', 0);
  assert.deepEqual(a.answers, ['sont passées']);
  assert.equal(a.aux, 'être');
  const b = passer.build('~passer', 'ind.pc', 1);
  assert.deepEqual(b.answers, ['ont passé']);
  assert.equal(b.aux, 'avoir');
  // The checker names a wrong auxiliary, as for a generated sentence.
  const checker = createChecker({ verbs: VERBS });
  assert.equal(checker.check(a, 'sont passées').verdict, 'correct');
  assert.deepEqual(checker.check(a, 'ont passé').note, { kind: 'auxiliary', expected: 'être' });
  assert.equal(corpus.build('~parler', 'ind.pc', 0).aux, null);
});

test('the checker accepts a corpus exercise as it does a generated one', () => {
  const checker = createChecker({ verbs: VERBS });
  const ex = corpus.build('~parler', 'ind.pc', 0);
  assert.equal(checker.check(ex, 'avons parlé').verdict, 'correct');
  assert.equal(checker.check(ex, 'avons parle').verdict, 'accent');
  assert.deepEqual(checker.check(ex, 'parlions').note, { kind: 'form', formId: 'ind.imparfait', person: 3 });
});

// ── the practice view's draw, with a stub context ──────────────────────────
const patterns = createPatterns({ verbs: VERBS, models: PATTERN_MODELS, alone: PATTERN_ALONE, simpleFormIds: SIMPLE_FORM_IDS });
function makeCtx(verbs, stats = {}) {
  const saved = [];
  return {
    patterns,
    corpus,
    selection: { verbs, forms: ['ind.pc'] },
    stats,
    store: { saveStats: (s) => saved.push(s) },
    generator: { generate: (_sel, pick) => ({ generated: true, infinitive: pick.verb, formId: pick.formId, ref: { verb: pick.verb, frameId: 'f' } }) },
    saved,
  };
}
const key = pairKey('~parler', 'ind.pc');

test('drawExercise shows corpus sentences in order, never twice before the item is used up', () => {
  const ctx = makeCtx(['parler', 'réparer', 'couper']);
  const shown = [];
  for (let i = 0; i < 4; i++) shown.push(drawExercise(ctx, null, all).ref.corpus);
  assert.deepEqual(shown, [0, 1, 2, 3]);
  assert.equal(ctx.stats[key].n, 4);
  assert.equal(ctx.saved.at(-1)[key].n, 4, 'the cursor is saved with the statistics');
  assert.equal(drawExercise(ctx, null, all).ref.corpus, 0, 'then from the beginning');
});

test('drawExercise skips verbs that are switched off and resumes from a saved cursor', () => {
  const ctx = makeCtx(['parler'], advanceCursor({}, key, 1));
  assert.equal(drawExercise(ctx, null, all).ref.corpus, 3);
  assert.equal(ctx.stats[key].n, 4);
});

test('answering keeps the cursor; the cursor does not count as an answer', () => {
  const ctx = makeCtx(['parler', 'réparer', 'couper']);
  drawExercise(ctx, null, all);
  assert.equal(ctx.stats[key].seen, 0);
  ctx.stats = record(ctx.stats, '~parler', 'ind.pc', true);
  assert.equal(ctx.stats[key].n, 1);
  assert.equal(drawExercise(ctx, null, all).ref.corpus, 1);
});

test('drawExercise falls back to the generator: no corpus for the pattern, or none of its verbs selected', () => {
  const other = makeCtx(['aller']);
  const ex = drawExercise(other, null, all);
  assert.equal(ex.generated, true);
  assert.deepEqual(other.stats, {}, 'no cursor is created for a generated sentence');
  // louer is of the parler pattern but has no sentence in this fixture.
  const louer = makeCtx(['louer']);
  assert.equal(drawExercise(louer, null, all).generated, true);
  assert.deepEqual(louer.saved, []);
});
