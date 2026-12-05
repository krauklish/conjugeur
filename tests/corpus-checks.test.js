// The mechanical checks every corpus sentence must pass (tools/corpus/lib.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSentence, checkSet, splitMarked, slugOf, triggerOf } from '../tools/corpus/lib.mjs';
import { hasLemma, VOCAB } from '../tools/corpus/vocab.mjs';
import { patterns, conj, renderModule, personsOf, choose, chooseShort } from '../tools/corpus/pipeline.mjs';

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

test('choose fills an item of 6: one of each person, no verb twice in a big pattern, caps on openings and triggers', () => {
  const verbs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const cands = [];
  // 48 candidates: persons and verbs cycle; 36 of them quote the same trigger; 6 sentences open alike.
  for (let i = 0; i < 48; i++) cands.push({ id: `c${i}`, verb: verbs[(i < 36 ? i : i + 3) % 8], person: i % 6, text: `Début${Math.floor(i / 6)} mot encore, ils ___ ${'x'.repeat(i + 1)} ici.`, lemmas: [`l${i}`], cue: i < 36 ? '« Si » : hypothèse → conditionnel présent' : `« t${i} » : x → conditionnel présent` });
  const picked = choose([], cands, 6, { verbs, persons: [0, 1, 2, 3, 4, 5] });
  assert.equal(picked.length, 6);
  assert.deepEqual(picked.map((c) => c.person).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(new Set(picked.map((c) => c.verb)).size, 6, 'no verb twice while 8 verbs are available');
  assert.ok(picked.filter((c) => triggerOf(c.cue) === 'si').length <= 2);
  assert.ok(picked.every((c, i) => i === 0 || cands.indexOf(c) > cands.indexOf(picked[i - 1])), 'returned in the pool\'s order');
});

test('choose prefers verbs not yet met in the pattern\'s other forms, and lemmas used least', () => {
  const verbs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const cands = [];
  for (let i = 0; i < 16; i++) cands.push({ id: `c${i}`, verb: verbs[i % 8], person: i % 6, text: `Phrase ${i} ${'x'.repeat(i + 1)} ___ ${'y'.repeat(i + 1)}.`, lemmas: [`l${i}`], cue: `« t${i} » : x → présent` });
  const verbUse = new Map([['a', 1], ['b', 1], ['c', 1], ['d', 1]]);
  const picked = choose([], cands, 6, { verbs, persons: [0, 1, 2, 3, 4, 5], verbUse });
  assert.equal(picked.filter((c) => ['e', 'f', 'g', 'h'].includes(c.verb)).length, 4, 'the four unmet verbs are taken first');
  // Two candidates per person, same verb, one with lemmas used a lot elsewhere: the fresh ones win.
  const twins = [];
  for (let p = 0; p < 6; p++) for (const kind of ['worn', 'fresh']) twins.push({ id: `${kind}${p}`, verb: 'a', person: p, text: `Phrase ${kind}${p} ${'x'.repeat(p + 1)} ___ ici.`, lemmas: [`${kind}${p}`], cue: `« t${kind}${p} » : x → présent` });
  const lemmaUse = new Map(twins.filter((c) => c.id.startsWith('worn')).map((c) => [c.lemmas[0], 9]));
  const again = choose([], twins, 6, { verbs: ['a'], persons: [0, 1, 2, 3, 4, 5], lemmaUse });
  assert.ok(again.every((c) => c.id.startsWith('fresh')), 'lemmas used least come first');
});

test('choose keeps what is there, stops short rather than break a limit, and handles one-person verbs', () => {
  const only = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, verb: 'falloir', person: 2, text: `Phrase ${i} ${'x'.repeat(i + 1)} ___ ${'y'.repeat(i + 1)}.`, lemmas: [`l${i}`], cue: `« t${i} » : x → présent` }));
  assert.equal(choose([], only(20), 6, { verbs: ['falloir'], persons: [2] }).length, 6);
  const kept = only(2);
  assert.equal(choose(kept, only(20).slice(2), 6, { verbs: ['falloir'], persons: [2] }).length, 4);
  // Only 3 persons in the pool: an item of 6 cannot be filled without a person twice, so it stays short.
  const few = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, verb: 'parler', person: i % 3, text: `Phrase ${i} ${'x'.repeat(i + 1)} ___ ${'y'.repeat(i + 1)}.`, lemmas: [`l${i}`], cue: `« t${i} » : x → présent` }));
  assert.equal(choose([], few, 6, { verbs: ['parler'], persons: [0, 1, 2, 3, 4, 5] }).length, 3);
});

test('every verb of a pattern must turn up somewhere in its seven forms', () => {
  const mk = (id, verb, person, form) => ({ ...good, id, form, verb, person, pattern: '~parler', text: `Phrase ${id} ${'x'.repeat(person + 3)} ___ ici encore.`, lemmas: [`l${id}`], cue: `« t${id} » : x → passé composé` });
  const list = ['discuter', 'parler'].flatMap((v, k) => [0, 1, 2, 3, 4, 5].map((p) => mk(`${v}${p}`, v, p, k ? 'ind.pc' : 'ind.present')));
  const none = checkSet(list.filter((s) => s.verb === 'parler'), { verbsOf: () => ['discuter', 'parler'], personsOf: () => [0, 1, 2, 3, 4, 5] });
  has(none, /verb discuter has no sentence in any form/);
  assert.deepEqual(checkSet(list, { verbsOf: () => ['discuter', 'parler'], personsOf: () => [0, 1, 2, 3, 4, 5] }).filter((p) => /no sentence in any form/.test(p)), []);
});

test('choose spreads an item over the persons a pattern has even when the cap would allow a lopsided one', () => {
  // 5 persons, 6 sentences: the cap is 2 each, so 2, 2, 2, 0, 0 would respect it; evenness needs 2, 1, 1, 1, 1.
  const pool = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, verb: 'parler', person: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4][i % 13] ?? 0, text: `Phrase ${i} ${'x'.repeat(i + 1)} ___ ${'y'.repeat(i + 1)}.`, lemmas: [`l${i}`], cue: `« t${i} » : x → présent` }));
  const picked = choose([], pool, 6, { verbs: ['parler'], persons: [0, 1, 2, 3, 4] });
  const per = [0, 1, 2, 3, 4].map((p) => picked.filter((c) => c.person === p).length);
  assert.equal(picked.length, 6);
  assert.ok(per.every((k) => k >= 1 && k <= 2), `persons ${per}`);
});

// ── two independent blind solvers ──────────────────────────────────────────
import { judgeSolves } from '../tools/corpus/pipeline.mjs';
const cand = { pattern: '~parler', form: 'ind.pc', verb: 'discuter', person: 3, gender: null, number: 'p' };
const said = (best, answer, also = []) => ({ best, answer, also });

test('two solvers: a candidate is kept only if both give the target and name no other form', () => {
  const tags = ['solve1', 'solve2'];
  const right = said('ind.pc', 'avons discuté');
  assert.deepEqual(judgeSolves(cand, [right, right], tags), []);
  // One of them hesitates: rejected, and the reason says which solver.
  assert.deepEqual(judgeSolves(cand, [right, said('ind.pc', 'avons discuté', ['ind.imparfait'])], tags), ['solve2: solver also accepts ind.imparfait']);
  // One picks another form.
  assert.deepEqual(judgeSolves(cand, [said('ind.imparfait', 'discutions'), right], tags), ['solve1: solver chose ind.imparfait']);
  // The right form but for another person: the sentence does not show who speaks.
  assert.match(judgeSolves(cand, [right, said('ind.pc', 'ai discuté')], tags)[0], /^solve2: solver wrote "ai discuté"/);
});

test('two solvers: a missing answer leaves the candidate undecided, unless the other already condemns it', () => {
  const right = said('ind.pc', 'avons discuté');
  assert.equal(judgeSolves(cand, [right, undefined]), null);
  assert.deepEqual(judgeSolves(cand, [said('ind.futur', 'discuterons'), undefined], ['a', 'b']), ['a: solver chose ind.futur']);
  // A single solver keeps the plain reasons.
  assert.deepEqual(judgeSolves(cand, [said('ind.pc', 'avons discuté', ['ind.present'])]), ['solver also accepts ind.present']);
});

test('chooseShort balances an item that cannot reach 6 for the length it ships', () => {
  // 3 sentences of verb a (persons 0-2) and 1 of verb b: choose(…, 6) takes all four, and then
  // verb a has 3 of 4 sentences while its even share is 2. chooseShort falls back to a size it
  // can fill within the caps: 3 sentences, 2 of a and 1 of b.
  const mk = (id, verb, person) => ({ id, verb, person, text: `Phrase ${id} ${'x'.repeat(person + 1)} ___ ${'y'.repeat(person + 2)}.`, lemmas: [`l${id}`], cue: `« t${id} » : x → présent` });
  const pool = [mk('a0', 'a', 0), mk('a1', 'a', 1), mk('a2', 'a', 2), mk('b3', 'b', 3)];
  const ctx = { verbs: ['a', 'b'], persons: [0, 1, 2, 3, 4, 5] };
  assert.equal(choose([], pool, 6, ctx).length, 4, 'the plain pick ships 4, with verb a three times');
  const got = chooseShort(pool, 6, ctx);
  assert.equal(got.length, 3);
  assert.ok(got.filter((c) => c.verb === 'a').length <= 2);
  assert.deepEqual(chooseShort([], 6, ctx), []);
});
