// Reflexive verbs (pronoun inside the answer, être auxiliary, agreement) and the conditionnel présent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VERBS } from '../js/data/verbs.js';
import { createConjugator } from '../js/core/conjugator.js';
import { createChecker } from '../js/core/checker.js';

const conj = createConjugator(VERBS);
const c = (inf, form, subject) => conj.conjugate(inf, form, subject);

test('reflexive pronoun by person, with m\'/t\'/s\' before a vowel sound', () => {
  assert.deepEqual(c('se lever', 'ind.present', { person: 0 }), ['me lève']);
  assert.deepEqual(c('se lever', 'ind.present', { person: 3 }), ['nous levons']);
  assert.deepEqual(c('se lever', 'ind.present', { person: 5 }), ['se lèvent']);
  assert.deepEqual(c("s'intéresser", 'ind.present', { person: 0 }), ["m'intéresse"]);
  assert.deepEqual(c("s'intéresser", 'ind.imparfait', { person: 1 }), ["t'intéressais"]);
  assert.deepEqual(c("s'intéresser", 'ind.imparfait', { person: 4 }), ['vous intéressiez']);
});

test('reflexive compound tenses: être, agreement, pronoun before the auxiliary', () => {
  assert.deepEqual(c("s'intéresser", 'ind.pc', { person: 2, gender: 'f', number: 's' }), ["s'est intéressée"]);
  assert.deepEqual(c('se concentrer', 'ind.pc', { person: 0, gender: 'm' }), ['me suis concentré']);
  assert.deepEqual(c("s'arrêter", 'ind.pc', { person: 5, gender: 'f' }), ['se sont arrêtées']);
  assert.deepEqual(c("s'arrêter", 'subj.passe', { person: 5, gender: 'm' }), ['se soient arrêtés']);
  assert.deepEqual(c("s'arrêter", 'ind.pc', { person: 1, gender: 'f', number: 's' }), ["t'es arrêtée"]);
});

test('se rappeler qqc.: the participle stays invariable', () => {
  assert.deepEqual(c('se rappeler', 'ind.pc', { person: 2, gender: 'f', number: 's' }), ["s'est rappelé"]);
  assert.deepEqual(c('se rappeler', 'ind.pc', { person: 5, gender: 'f' }), ['se sont rappelé']);
});

test('spelling-change reflexive verbs', () => {
  assert.deepEqual(c('se rappeler', 'ind.present', { person: 0 }), ['me rappelle']);
  assert.deepEqual(c('se lever', 'ind.futur', { person: 0 }), ['me lèverai']);
  assert.deepEqual(c('se lever', 'subj.present', { person: 3 }), ['nous levions']);
});

test('conditionnel présent = futur stem + imparfait endings', () => {
  assert.deepEqual(c('être', 'cond.present', { person: 0 }), ['serais']);
  assert.deepEqual(c('venir', 'cond.present', { person: 4 }), ['viendriez']);
  assert.deepEqual(c('voir', 'cond.present', { person: 2 }), ['verrait']);
  assert.deepEqual(c('falloir', 'cond.present', { person: 2 }), ['faudrait']);
  assert.equal(c('falloir', 'cond.present', { person: 0 }), null);
  assert.deepEqual(c('corriger', 'cond.present', { person: 3 }), ['corrigerions']);
  assert.deepEqual(c('jeter', 'cond.present', { person: 0 }), ['jetterais']);
});

test('checker: reflexive pronoun forgotten is diagnosed', () => {
  const checker = createChecker({ verbs: VERBS });
  const ex = { infinitive: 'se lever', formId: 'ind.present', person: 0, aux: null, answers: ['me lève'] };
  assert.equal(checker.check(ex, 'me lève').verdict, 'correct');
  const r = checker.check(ex, 'lève');
  assert.equal(r.verdict, 'wrong');
  assert.equal(r.note?.kind, 'pronoun');
  const r2 = checker.check({ ...ex, infinitive: "s'intéresser", answers: ["m'intéresse"] }, 'intéresse');
  assert.equal(r2.note?.kind, 'pronoun');
});
