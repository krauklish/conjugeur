// The four core verbs added on 2026-12-04 (s'occuper, finir, partir, se sentir) on the real data,
// and the sentence-content invariant for every verb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS } from '../js/data/forms.js';
import { VERBS } from '../js/data/verbs.js';
import { SUBJECTS } from '../js/data/subjects.js';
import { FRAMES } from '../js/data/frames.js';
import { COMPLEMENTS } from '../js/data/complements.js';
import { createConjugator } from '../js/core/conjugator.js';
import { createGenerator } from '../js/core/generator.js';
import { createChecker } from '../js/core/checker.js';
import { verbHint } from '../js/ui/strings.js';

const conj = createConjugator(VERBS);
const c = (inf, form, subject) => conj.conjugate(inf, form, subject);
const gen = createGenerator({ verbs: VERBS, subjects: SUBJECTS, frames: FRAMES, complements: COMPLEMENTS });

test("s'occuper: regular -er, elided pronoun, être with agreement", () => {
  assert.deepEqual(c("s'occuper", 'ind.present', { person: 0 }), ["m'occupe"]);
  assert.deepEqual(c("s'occuper", 'ind.present', { person: 3 }), ['nous occupons']);
  assert.deepEqual(c("s'occuper", 'ind.imparfait', { person: 5 }), ["s'occupaient"]);
  assert.deepEqual(c("s'occuper", 'cond.present', { person: 1 }), ["t'occuperais"]);
  assert.deepEqual(c("s'occuper", 'ind.pc', { person: 2, gender: 'f' }), ["s'est occupée"]);
  assert.deepEqual(c("s'occuper", 'subj.passe', { person: 5, gender: 'm' }), ['se soient occupés']);
});

test('finir: -iss- in the plural, the imparfait and the subjonctif; avoir', () => {
  assert.deepEqual(c('finir', 'ind.present', { person: 2 }), ['finit']);
  assert.deepEqual(c('finir', 'ind.present', { person: 5 }), ['finissent']);
  assert.deepEqual(c('finir', 'ind.imparfait', { person: 0 }), ['finissais']);
  assert.deepEqual(c('finir', 'ind.futur', { person: 3 }), ['finirons']);
  assert.deepEqual(c('finir', 'subj.present', { person: 0 }), ['finisse']);
  assert.deepEqual(c('finir', 'ind.pc', { person: 2, gender: 'f' }), ['a fini']);
});

test('partir: short singular stem, no -iss-, être with agreement', () => {
  assert.deepEqual(c('partir', 'ind.present', { person: 0 }), ['pars']);
  assert.deepEqual(c('partir', 'ind.present', { person: 3 }), ['partons']);
  assert.deepEqual(c('partir', 'subj.present', { person: 2 }), ['parte']);
  assert.deepEqual(c('partir', 'ind.pc', { person: 5, gender: 'f' }), ['sont parties']);
  assert.deepEqual(c('partir', 'subj.passe', { person: 0, gender: 'm' }), ['sois parti']);
});

test('se sentir: conjugates like the lesson verb sentir, but reflexive with être', () => {
  const plain = conj.getVerb('sentir');
  const reflexive = conj.getVerb('se sentir');
  assert.deepEqual(reflexive.simple, { ...reflexive.simple, ...plain.simple });
  assert.equal(plain.aux, 'avoir');
  assert.deepEqual(c('se sentir', 'ind.present', { person: 2 }), ['se sent']);
  assert.deepEqual(c('se sentir', 'ind.pc', { person: 2, gender: 'f' }), ["s'est sentie"]);
  assert.deepEqual(c('sentir', 'ind.pc', { person: 2, gender: 'f' }), ['a senti']);
});

test('checker: a forgotten pronoun and the wrong auxiliary are diagnosed for the new verbs', () => {
  const checker = createChecker({ verbs: VERBS });
  const ex = { infinitive: "s'occuper", formId: 'ind.present', person: 0, aux: null, answers: ["m'occupe"] };
  assert.equal(checker.check(ex, 'm’occupe').verdict, 'correct');
  assert.equal(checker.check(ex, 'occupe').note?.kind, 'pronoun');
  const pc = { infinitive: 'partir', formId: 'ind.pc', person: 0, aux: null, answers: ['suis parti', 'suis partie'] };
  assert.equal(checker.check(pc, 'ai parti').note?.kind, 'auxiliary');
});

test('the hint names the 2e groupe', () => {
  assert.equal(verbHint('finir', 2), 'finir · 2e groupe');
  assert.equal(verbHint('partir', 3), 'partir · irrégulier');
});

test('every verb × form keeps at least 3 usable frames and 3 usable complements', () => {
  for (const v of VERBS) for (const f of FORMS) {
    const cands = gen.candidates(v.inf, f.id);
    assert.ok(new Set(cands.map((x) => x.frameId)).size >= 3, `${v.inf} × ${f.id}: frames`);
    assert.ok(new Set(cands.map((x) => x.complementIndex)).size >= 3, `${v.inf} × ${f.id}: complements`);
  }
});
