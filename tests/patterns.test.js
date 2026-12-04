// Conjugation patterns: assignment of the real verbs, and the proof that verbs
// sharing a pattern conjugate alike apart from the stem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, SIMPLE_FORM_IDS } from '../js/data/forms.js';
import { VERBS } from '../js/data/verbs.js';
import { COMPLEMENTS } from '../js/data/complements.js';
import { PATTERN_MODELS, PATTERN_ALONE } from '../js/data/patterns.js';
import { createPatterns, stemOf, bareInfinitive, patternId, isPatternId, PATTERN_PREFIX } from '../js/core/patterns.js';
import { createConjugator } from '../js/core/conjugator.js';
import { patternLabel } from '../js/ui/strings.js';

const make = (verbs = VERBS, models = PATTERN_MODELS, alone = PATTERN_ALONE) => createPatterns({ verbs, models, alone, simpleFormIds: SIMPLE_FORM_IDS });
const patterns = make();
const byInf = new Map(VERBS.map((v) => [v.inf, v]));
const of = (inf) => patterns.model(patterns.of(inf));

test('the real data is sound: every verb has a pattern, every model is used', () => {
  assert.deepEqual(patterns.problems, []);
  for (const v of VERBS) assert.ok(isPatternId(patterns.of(v.inf)), v.inf);
  assert.equal(patterns.ids.length, PATTERN_MODELS.length);
  assert.deepEqual(patterns.ids, PATTERN_MODELS.map(patternId));
  for (const id of patterns.ids) assert.ok(patterns.verbsOf(id).includes(patterns.model(id)), id);
  // Every verb is in exactly one pattern.
  assert.deepEqual(patterns.ids.flatMap((id) => patterns.verbsOf(id)).sort(), VERBS.map((v) => v.inf).sort());
  assert.equal(patterns.of('nope'), null);
});

test('pattern ids can never be mistaken for an infinitive', () => {
  for (const v of VERBS) assert.ok(!v.inf.startsWith(PATTERN_PREFIX) && !v.inf.includes('|'), v.inf);
  for (const id of patterns.ids) assert.ok(!byInf.has(id), id);
});

test('assignment of representative verbs', () => {
  // Plain -er verbs, core and lesson, share one pattern.
  for (const v of ['parler', 'trouver', 'donner', 'aimer', 'penser', 'louer', 'planifier']) assert.equal(of(v), 'parler', v);
  // Irregular verbs are on their own.
  for (const v of ['être', 'avoir', 'aller', 'faire', 'venir', 'prendre', 'falloir', 'convaincre', 'cueillir']) {
    assert.equal(of(v), v);
    assert.deepEqual(patterns.verbsOf(patterns.of(v)), [v]);
  }
  // -er spelling subtypes are not plain -er, and not each other.
  assert.equal(of('corriger'), 'corriger');
  assert.deepEqual(patterns.verbsOf(patternId('corriger')), ['corriger', 'partager', 'ranger']);
  assert.deepEqual(patterns.verbsOf(patternId('commencer')), ['commencer', 'tracer']);
  const subtypes = ['corriger', 'commencer', 'jeter', 'congeler', 'protéger', 'essayer'].map(of);
  assert.equal(new Set([...subtypes, 'parler']).size, 7);
  // The -iss- type, and the two verbs like partir, split by auxiliary and by reflexive.
  assert.equal(of('finir'), 'finir');
  assert.equal(new Set(['partir', 'sentir', 'se sentir'].map(of)).size, 3);
  // Same tables as venir, other auxiliary.
  assert.notEqual(of('soutenir'), of('venir'));
  // Not like voir / dire.
  assert.notEqual(of('prévoir'), of('voir'));
  assert.notEqual(of('prédire'), of('dire'));
  assert.equal(of('prédire'), 'reconstruire');
});

test('reflexive verbs never share a pattern with non-reflexive ones; nor être with avoir', () => {
  for (const id of patterns.ids) {
    const members = patterns.verbsOf(id).map((inf) => byInf.get(inf));
    assert.equal(new Set(members.map((v) => !!v.pronominal)).size, 1, `${id}: reflexive mixed`);
    assert.equal(new Set(members.map((v) => v.aux)).size, 1, `${id}: auxiliaries mixed`);
    assert.equal(new Set(members.map((v) => !!v.ppInvariable)).size, 1, `${id}: participle agreement mixed`);
    assert.equal(new Set(members.map((v) => !!v.impersonal)).size, 1, `${id}: impersonal mixed`);
  }
  assert.deepEqual(patterns.verbsOf(patternId("s'arrêter")),
    ["s'occuper", "s'arrêter", 'se réveiller', 'se concentrer', "s'intéresser", 'se distancier', 'se débarrasser']);
  assert.equal(of('se lever'), 'se lever');
  assert.equal(of('se rappeler'), 'se rappeler');
  assert.equal(of('entrer'), 'entrer'); // regular -er, but être
  assert.notEqual(of('entrer'), of('parler'));
});

test('a verb whose auxiliary depends on the meaning is alone in its pattern', () => {
  assert.deepEqual(patterns.verbsOf(patternId('passer')), ['passer']);
  for (const [inf, list] of Object.entries(COMPLEMENTS)) {
    if (list.some((c) => c.aux)) assert.deepEqual(patterns.verbsOf(patterns.of(inf)), [inf], inf);
  }
});

// The proof. For every pattern, every member's every form is the model's form
// with the model's stem replaced by the member's: same endings from the stems.
// Checked on the stored tables and on what the conjugator really answers
// (compound forms included: auxiliary, agreement, reflexive pronoun).
test('same pattern ⇒ same endings from the stems, in every form', () => {
  const conj = createConjugator(VERBS);
  const subjects = [];
  for (let person = 0; person < 6; person++) for (const gender of ['m', 'f']) subjects.push({ person, gender });
  // « m'occupe » / « me lève »: the pronoun elides before a vowel; compare without it.
  const bare = (answer) => answer.replace(/^(m'|t'|s')/, '').replace(/^(me|te|se|nous|vous) /, '');
  let compared = 0;
  for (const id of patterns.ids) {
    const model = byInf.get(patterns.model(id));
    const ms = stemOf(model, SIMPLE_FORM_IDS);
    for (const inf of patterns.verbsOf(id)) {
      const verb = byInf.get(inf);
      const vs = stemOf(verb, SIMPLE_FORM_IDS);
      const swap = (w) => {
        assert.ok(w.startsWith(ms), `${model.inf}: "${w}" does not start with stem "${ms}"`);
        return vs + w.slice(ms.length);
      };
      assert.equal(bareInfinitive(verb.inf), swap(bareInfinitive(model.inf)), `${inf} infinitive`);
      assert.equal(verb.pp, swap(model.pp), `${inf} participle`);
      for (const f of SIMPLE_FORM_IDS) {
        assert.deepEqual(verb.simple[f], model.simple[f].map((w) => (w == null ? null : swap(w))), `${inf} ${f}`);
      }
      for (const { id: formId, kind } of FORMS) for (const subject of subjects) {
        const got = conj.conjugate(inf, formId, subject);
        const want = conj.conjugate(model.inf, formId, subject);
        if (want == null) { assert.equal(got, null, `${inf} ${formId}`); continue; }
        const expected = want.map((a) => {
          const words = bare(a).split(' ');
          // Simple form: the verb itself. Compound: auxiliary (identical) + participle.
          const last = words.length - 1;
          assert.equal(words.length, kind === 'compound' ? 2 : 1, a);
          words[last] = swap(words[last]);
          return words.join(' ');
        });
        assert.deepEqual(got.map(bare), expected, `${inf} ${formId} p${subject.person}${subject.gender}`);
        // Reflexive or not is the same for both, so both answers carry a pronoun or neither does.
        assert.equal(got[0] === bare(got[0]), want[0] === bare(want[0]), `${inf} ${formId} pronoun`);
        compared++;
      }
    }
  }
  assert.equal(compared > 5000, true);
});

test('and the other way round: verbs that conjugate alike are not split without a stated reason', () => {
  // Rebuilding with every verb as a candidate model reports each verb that
  // duplicates an earlier one; those are exactly the verbs sharing a pattern.
  const everyVerb = make(VERBS, VERBS.map((v) => v.inf));
  const duplicates = everyVerb.problems.filter((p) => p.includes('already a model')).length;
  assert.equal(VERBS.length - duplicates, patterns.ids.length);
});

// --- validation: what `npm run validate` relies on ---

const verb = (inf, stem, extra = {}) => ({
  inf, group: 1, aux: 'avoir', pp: `${stem}é`,
  simple: Object.fromEntries(SIMPLE_FORM_IDS.map((id) => [id, ['e', 'es', 'e', 'ons', 'ez', 'ent'].map((e) => `${stem}${id.length}${e}`)])),
  ...extra,
});

test('a verb missing a pattern is a problem, and still gets a working pattern of its own', () => {
  const p = make([verb('parler', 'parl'), verb('chanter', 'chant'), verb('entrer', 'entr', { aux: 'être' })], ['parler'], []);
  assert.equal(p.of('chanter'), patternId('parler'));
  assert.equal(p.problems.length, 1);
  assert.match(p.problems[0], /^entrer: no pattern/);
  assert.equal(p.of('entrer'), patternId('entrer'));
  assert.deepEqual(p.verbsOf(patternId('entrer')), ['entrer']);
  assert.deepEqual(p.ids, [patternId('parler'), patternId('entrer')]);
});

test('bad model lists are problems: unknown, repeated, or two models that conjugate alike', () => {
  const verbs = [verb('parler', 'parl'), verb('chanter', 'chant')];
  assert.match(make(verbs, ['parler', 'nope'], []).problems[0], /model nope: unknown verb/);
  assert.match(make(verbs, ['parler', 'parler'], []).problems[0], /listed twice/);
  assert.match(make(verbs, ['parler', 'chanter'], []).problems[0], /model chanter: conjugates like parler/);
  // …unless one of them is declared alone.
  assert.deepEqual(make(verbs, ['parler', 'chanter'], ['chanter']).problems, []);
  assert.match(make(verbs, ['parler'], ['nope']).problems[0], /alone: unknown verb nope/);
  assert.match(make([verb('~x', 'x')], ['~x'], []).problems[0], /must not start with/);
});

test('every difference the learner must get right splits a pattern', () => {
  const base = verb('parler', 'parl');
  const split = (other) => make([base, other], ['parler'], []).problems.length === 1;
  assert.equal(split(verb('chanter', 'chant')), false);
  assert.equal(split(verb('entrer', 'entr', { aux: 'être' })), true);
  assert.equal(split(verb('se laver', 'lav', { pronominal: true })), true);
  assert.equal(split(verb('se parler', 'parl', { ppInvariable: true })), true);
  const oneForm = verb('manger', 'mang');
  oneForm.simple[SIMPLE_FORM_IDS[0]][3] += 'x';
  assert.equal(split(oneForm), true);
  assert.equal(split({ ...verb('finir', 'fin'), pp: 'fini' }), true);
});

test('labels: the model verb, and how many others follow it', () => {
  assert.equal(patternLabel('aller', 1), 'aller');
  assert.equal(patternLabel('commencer', 2), 'commencer et 1\u00a0autre');
  assert.equal(patternLabel('parler', 20), 'parler et 19\u00a0autres');
});
