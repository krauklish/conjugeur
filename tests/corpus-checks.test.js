// The mechanical checks every corpus sentence must pass (tools/corpus/lib.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSentence, checkSet, splitMarked, slugOf, triggerOf } from '../tools/corpus/lib.mjs';
import { hasLemma, VOCAB } from '../tools/corpus/vocab.mjs';
import { patterns, conj, renderModule, personsOf, chooseWithin } from '../tools/corpus/pipeline.mjs';

const ctx = { conj, patterns };
const good = {
  pattern: '~parler', form: 'ind.pc', verb: 'discuter', person: 3, subject: 'nous', gender: null, number: 'p',
  text: 'Hier soir, nous ___ du projet avec la directrice.', answer: 'avons discuté',
  lemmas: ['projet', 'directeur'], cue: '« Hier soir » : action terminée à un moment précis → passé composé',
};
const problems = (over) => checkSentence({ ...good, ...over }, ctx);
const has = (list, re) => assert.ok(list.some((p) => re.test(p)), `expected ${re} in ${JSON.stringify(list)}`);

test('a sound sentence passes', () => {
  assert.deepEqual(problems({}), []);
});

test('the blank: exactly one, not first, no inversion, nothing glued to it', () => {
  has(problems({ text: 'Hier soir, nous avons discuté du projet avec la directrice.' }), /exactly one blank/);
  has(problems({ text: 'Hier soir, nous ___ du projet ___ la directrice.' }), /exactly one blank/);
  has(problems({ text: '___ nous du projet avec la directrice hier soir ?', cue: '« hier soir » : action terminée → passé composé' }), /at the start/);
  has(problems({ text: 'Hier soir, ___-nous du projet avec la directrice ?' }), /no inversion/);
  has(problems({ text: 'Hier soir, nous___ du projet avec la directrice.' }), /must follow a space/);
});

test('the writer\'s form must be the conjugator\'s, for that verb, form and person', () => {
  has(problems({ answer: 'avons discutés' }), /the conjugator gives "avons discuté"/);
  has(problems({ answer: 'discutions' }), /the conjugator gives/);
  has(problems({ answer: 'ont discuté' }), /the conjugator gives/);
  has(problems({ verb: 'aller' }), /is not of pattern/);
});

test('elision before the blank is checked for every accepted answer', () => {
  const je = { person: 0, subject: 'je', number: 's', answer: 'ai discuté' };
  has(problems({ ...je, text: 'Hier soir, je ___ du projet avec la directrice.' }), /must elide/);
  assert.deepEqual(problems({ ...je, subject: "j'", text: "Hier soir, j'___ du projet avec la directrice." }), []);
  has(problems({ ...je, subject: "j'", form: 'ind.futur', answer: 'discuterai', text: "Demain soir, j'___ du projet avec la directrice.", cue: '« Demain soir » : avenir → futur simple' }), /elision: "j'" before/);
  has(checkSentence({ pattern: '~être', form: 'ind.present', verb: 'être', person: 2, subject: 'il', gender: 'm', number: 's',
    text: 'En ce moment, il ne ___ pas content de son travail.', lemmas: ['content', 'travail'], cue: '« En ce moment » : état actuel → présent' }, ctx), /"ne" must elide before "est"/);
});

test('subject metadata must agree with the sentence', () => {
  has(problems({ person: 5, number: 'p', answer: 'ont discuté' }), /"nous" cannot be person 3p/);
  has(problems({ subject: 'vous' }), /is not before the blank/);
  has(problems({ number: 's' }), /number: must be "p"/);
  const il = { person: 2, number: 's', answer: 'a discuté', text: 'Hier soir, il ___ du projet avec la directrice.' };
  has(problems({ ...il, subject: 'il', gender: 'f' }), /"il" is m/);
  assert.deepEqual(problems({ ...il, subject: 'il', gender: 'm' }), []);
  // An object pronoun between subject and verb is not the subject.
  assert.deepEqual(problems({ ...il, subject: 'il', gender: 'm', text: 'Hier soir, il nous ___ du projet de la directrice.', answer: 'a parlé', verb: 'parler' }), []);
  assert.deepEqual(problems({ ...il, subject: 'Le patron', gender: 'm', text: 'Hier soir, le patron nous ___ du projet de la directrice.', answer: 'a parlé', verb: 'parler' }), []);
  has(problems({ ...il, subject: 'Le patron', gender: 'm', person: 1, answer: 'as discuté', text: 'Hier soir, le patron ___ du projet avec la directrice.' }), /cannot be person 2s/);
  assert.deepEqual(problems({ subject: 'Léa et moi', text: 'Hier soir, Léa et moi ___ du projet avec la directrice.' }), []);
});

test('lemmas: two or three, from the vocabulary, from the menu, in the sentence', () => {
  has(problems({ lemmas: ['projet'] }), /2 or 3 distinct/);
  has(problems({ lemmas: ['projet', 'licorne'] }), /"licorne" is not in the vocabulary/);
  has(problems({ lemmas: ['projet', 'voiture'] }), /"voiture" is not in the sentence/);
  has(problems({ menu: ['projet', 'soir'] }), /"directeur" was not offered/);
  assert.equal(hasLemma('Mes travaux avancent.', 'travail'), true);
  assert.equal(hasLemma('Elle est sportive et méticuleuse.', 'sportif'), true);
  assert.equal(hasLemma('Elle est sportive et méticuleuse.', 'méticuleux'), true);
  assert.equal(hasLemma("Aujourd'hui, il pleut.", "aujourd'hui"), true);
  assert.equal(hasLemma('Il a deux portefeuilles.', 'porte'), false, 'whole words only');
});

test('the vocabulary has no repeated lemma and a few hundred entries', () => {
  assert.equal(new Set(VOCAB.map((e) => e.lemma)).size, VOCAB.length);
  assert.ok(VOCAB.length >= 300);
  assert.ok(VOCAB.filter((e) => e.src === 'lesson').length >= 100);
});

test('length and cue are checked', () => {
  has(problems({ text: 'Hier, nous ___ ensemble.', cue: '« Hier » : action terminée → passé composé', lemmas: ['ensemble', 'hier'] }), /length: 5 words/);
  has(problems({ cue: '' }), /cue: missing/);
  has(problems({ cue: 'Hier soir, donc passé composé' }), /must read/);
  has(problems({ cue: '« Hier soir » : action terminée → imparfait' }), /must end with "→ passé composé"/);
  has(problems({ cue: '« La semaine dernière » : action terminée → passé composé' }), /is not in the sentence/);
  assert.deepEqual(problems({ cue: '« Hier soir » + « avec » : action terminée → passé composé' }), []);
  assert.equal(triggerOf("« Qu'il » : x → y"), 'que il');
});

test('checkSet finds duplicates, near-duplicates and repeated lemma combinations', () => {
  const a = { ...good, id: 'a' };
  const set = (list) => checkSet(list, { verbsOf: patterns.verbsOf, balance: false });
  has(set([a, { ...good, id: 'b' }]), /b: duplicate of a/);
  has(set([a, { ...good, id: 'b', text: 'Hier soir, vous ___ du projet avec la directrice.', lemmas: ['projet', 'soir'] }]), /b: near-duplicate of a/);
  has(set([a, { ...good, id: 'b', text: 'Ce matin, le directeur ___ longtemps de son projet de loi.' }]), /b: same lemma combination as a/);
  assert.deepEqual(set([a, { ...good, id: 'b', text: 'Ce matin, le directeur ___ longtemps de son projet de loi.', lemmas: ['projet', 'loi'] }]), []);
});

test('checkSet requires persons and verbs to be balanced inside an item', () => {
  const list = [];
  for (let i = 0; i < 12; i++) list.push({ ...good, id: `s${i}`, text: `Phrase numéro ${i} : nous ___ ${'x'.repeat(i + 1)} avec la directrice.`, lemmas: ['projet', `l${i}`], cue: `« t${i} » : x → passé composé` });
  const out = checkSet(list, { verbsOf: () => ['discuter', 'parler'] });
  has(out, /person 1s has 0 of 12/);
  has(out, /person 1p has 12 of 12/);
  has(out, /verb parler has 0 of 12/);
});

test('helpers: marked sentence, slug, shipped module', () => {
  assert.deepEqual(splitMarked("Hier, j'[ai parlé] à Léa."), { text: "Hier, j'___ à Léa.", answer: 'ai parlé' });
  assert.equal(splitMarked('Hier, [je] [parle].'), null);
  assert.equal(splitMarked('Hier, je parle.'), null);
  assert.equal(slugOf('être'), 'etre');
  const mod = renderModule({ pattern: '~parler', forms: { 'ind.pc': [{ id: 'x', text: good.text, verb: 'discuter', person: 3, subject: 'nous', gender: null, number: 'p', lemmas: good.lemmas, cue: good.cue }] } });
  assert.match(mod, /'ind.pc': \[\n {6}\{"t":"Hier soir, nous ___ du projet avec la directrice.","v":"discuter","p":3,"n":"p","c":"« Hier soir »/);
});

// ── what the first pattern after the pilot needed ──────────────────────────
test('passer: the auxiliary is stored, required in compound forms only, and computes the answers', () => {
  const passer = {
    pattern: '~passer', form: 'ind.pc', verb: 'passer', person: 5, subject: 'mes parents', gender: 'f', number: 'p',
    text: 'Hier soir, mes parents ___ par Lyon pendant leur voyage de retour.', lemmas: ['soir', 'voyage'],
    cue: '« par Lyon » : passer par un endroit, auxiliaire être → passé composé',
  };
  const check = (over) => checkSentence({ ...passer, ...over }, ctx);
  has(check({}), /aux: passer needs the auxiliary/);
  assert.deepEqual(check({ aux: 'être', answer: 'sont passées' }), []);
  has(check({ aux: 'être', answer: 'ont passé' }), /the conjugator gives "sont passées"/);
  assert.deepEqual(check({ aux: 'avoir', answer: 'ont passé', lemmas: ['soir', 'médecin'], text: 'Hier soir, mes parents ___ trois heures chez le médecin.', cue: '« Hier soir » : action terminée → passé composé' }), []);
  has(check({ aux: 'être', form: 'ind.present', answer: 'passent', text: 'Chaque soir, mes parents ___ par Lyon avant de rentrer.', cue: '« Chaque soir » : habitude → présent' }), /only a compound form has an auxiliary/);
  has(checkSentence({ ...good, aux: 'être', answer: 'sont parlé' }, ctx), /has only the auxiliary the verb list gives/);
  has(check({ aux: 'zzz' }), /aux: zzz is neither/);
});

test('passer: both auxiliaries must be well represented in an item', () => {
  const list = [];
  for (let i = 0; i < 10; i++) {
    list.push({ ...good, id: `s${i}`, pattern: '~passer', verb: 'passer', aux: i < 9 ? 'avoir' : 'être', person: i % 6, text: `Phrase numéro ${i} : nous ___ ${'x'.repeat(i + 1)} avec la directrice.`, lemmas: ['projet', `l${i}`], cue: `« t${i} » : x → passé composé` });
  }
  has(checkSet(list, { verbsOf: () => ['passer'], personsOf: () => [0, 1, 2, 3, 4, 5] }), /auxiliary être has 1 of 10/);
});

test('falloir: balance counts only the persons the verb has', () => {
  assert.deepEqual(personsOf('~falloir'), [2]);
  assert.deepEqual(personsOf('~parler'), [0, 1, 2, 3, 4, 5]);
  const falloir = (i, over = {}) => ({
    ...good, id: `f${i}`, pattern: '~falloir', form: 'ind.present', verb: 'falloir', person: 2, subject: 'il', gender: 'm', number: 's', answer: 'faut',
    text: `Phrase numéro ${i} : il ___ ${'x'.repeat(i + 1)} avec la directrice.`, lemmas: ['projet', `l${i}`], cue: `« t${i} » : x → présent`, ...over,
  });
  const list = Array.from({ length: 10 }, (_, i) => falloir(i));
  assert.deepEqual(checkSet(list, { verbsOf: patterns.verbsOf, personsOf }), []);
  // A person the pattern does not have is an error; the six-person rule still holds elsewhere.
  has(checkSet([...list, falloir(11, { person: 3 })], { verbsOf: patterns.verbsOf, personsOf }), /person 1p does not exist/);
  has(checkSet(list.map((s) => ({ ...s, pattern: '~parler', verb: 'parler' })), { verbsOf: patterns.verbsOf, personsOf }), /person 1s has 0 of 10/);
  // And the sentence-level check: a verb with no form for the person.
  has(checkSentence(falloir(1, { person: 3, subject: 'nous', number: 'p', gender: null }), ctx), /no form of falloir/);
  assert.deepEqual(checkSentence({ ...falloir(1), answer: 'faut', text: 'Si tu veux réussir, il ___ travailler chaque soir sans exception.', form: 'ind.present', lemmas: ['réussir', 'soir'], cue: '« il » + « chaque soir » : nécessité générale → présent' }, ctx).filter((p) => !/lemmas/.test(p)), []);
});

test('reflexive verbs: the pronoun is inside the blank and the answer', () => {
  const lever = {
    pattern: '~se lever', form: 'ind.present', verb: 'se lever', person: 0, subject: 'je', gender: null, number: 's',
    text: 'Le dimanche, je ___ tard parce que je dors beaucoup.', answer: 'me lève', lemmas: ['dimanche', 'tard'],
    cue: '« Le dimanche » : habitude → présent',
  };
  const check = (over) => checkSentence({ ...lever, ...over }, ctx).filter((p) => !/^lemmas/.test(p));
  assert.deepEqual(check({}), []);
  has(check({ answer: 'lève' }), /the conjugator gives "me lève"/);
  // The pronoun left outside the blank, or something between the subject and the blank.
  has(check({ text: 'Le dimanche, je me ___ tard parce que je dors beaucoup.' }), /reflexive: "me" stands before the blank/);
  has(check({ text: "Le dimanche, je m'___ tard parce que je dors beaucoup." }), /reflexive|elision/);
  has(check({ text: 'Le dimanche, je le ___ tard parce que je dors beaucoup.' }), /reflexive: "le"/);
  // « ne » before the pronoun is fine; nous / vous are the subject, then the pronoun follows inside the blank.
  assert.deepEqual(check({ text: 'Le dimanche, je ne ___ jamais avant dix heures, même en vacances.' }), []);
  assert.deepEqual(check({ person: 3, subject: 'nous', number: 'p', answer: 'nous levons', text: 'Le dimanche, nous ___ tard parce que nous dormons beaucoup.' }), []);
  // The participle agrees with the subject: the sentence must show it, or both are accepted.
  const pc = { form: 'ind.pc', person: 2, subject: 'elle', gender: 'f', number: 's', answer: "s'est levée", text: 'Hier, elle ___ très tôt parce que son train partait à six heures.', cue: '« Hier » : action terminée → passé composé' };
  assert.deepEqual(check(pc), []);
  assert.deepEqual(conj.conjugate('se lever', 'ind.pc', { person: 2, gender: 'f', number: 's' }), ["s'est levée"]);
  assert.deepEqual(conj.conjugate('se lever', 'ind.pc', { person: 0 }), ['me suis levé', 'me suis levée']);
  // Verbs with an apostrophe in the pronoun elide as the conjugator says: « je m'arrête », « tu t'arrêtes ».
  assert.deepEqual(check({ verb: 'se lever', person: 1, subject: 'tu', answer: 'te lèves', text: 'Le dimanche, tu ___ tard parce que tu dors beaucoup.' }), []);
  assert.deepEqual(checkSentence({ ...lever, pattern: "~s'arrêter", verb: "s'arrêter", answer: "m'arrête", text: 'Le soir, je ___ de travailler à dix-huit heures précises.', lemmas: ['soir', 'travail'], cue: '« Le soir » : habitude → présent' }, ctx).filter((p) => !/^lemmas/.test(p)), []);
});

test('accept picks within the variety caps of the size it ends up with', () => {
  // 30 candidates, 24 of them quoting « si »: a full item (60) would allow 8 of those, but an item
  // that can only hold the 6 other cues plus some « si » must obey the caps scaled to its own size.
  const cands = [];
  for (let i = 0; i < 24; i++) cands.push({ verb: 'parler', person: i % 6, text: `Phrase ${i} sur un sujet ${'x'.repeat(i + 1)} ___ ici.`, lemmas: [`a${i}`], cue: `« Si » + imparfait : hypothèse → conditionnel présent` });
  for (let i = 0; i < 6; i++) cands.push({ verb: 'parler', person: i % 6, text: `Autre ${i} sujet ${'y'.repeat(i + 1)} ___ là.`, lemmas: [`b${i}`], cue: `« à ta place${i} » : conseil → conditionnel présent` });
  const picked = chooseWithin(cands, 60, ['parler']);
  const si = picked.filter((c) => triggerOf(c.cue) === 'si').length;
  assert.ok(si <= Math.max(2, Math.ceil((8 * picked.length) / 60)), `${si} « si » cues in ${picked.length}`);
  assert.ok(picked.length >= 6 && picked.length < 30);
});
