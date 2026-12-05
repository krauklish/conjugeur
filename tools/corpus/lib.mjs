// Mechanical checks of corpus sentences: pure functions shared by the
// generation pipeline (tools/corpus/pipeline.mjs), the validator
// (tools/validate-corpus.mjs) and the tests. Nothing here judges French: that
// is the blind solve and the language review. These checks catch what a
// program can catch for certain.

import { FORMS } from '../../js/data/forms.js';
import { normalizeAnswer, startsWithVowelSound, stripDiacritics } from '../../js/core/french.js';
import { formName } from '../../js/ui/strings.js';
import { VOCAB, hasLemma, wordsOf } from './vocab.mjs';

export const BLANK = '___';
export const PERSON_CODES = ['1s', '2s', '3s', '1p', '2p', '3p'];
export const MIN_WORDS = 6;
export const MAX_WORDS = 18; // the brief asks for 6–16; two words of tolerance
export const MAX_CUE = 130;
// An item (pattern × form) ships 6 sentences: more than a learner sees before they come round
// again (about 6 showings in the first two months), and the owner accepts the odd repeat later.
// The variety limits follow from that size: with 6 sentences, no more than 2 may start with the
// same three words or quote the same trigger, and persons and verbs are shared out evenly.
export const ITEM_SIZE = 6;
export const MAX_SAME_OPENING = 2; // sentences starting with the same three words
export const MAX_SAME_TRIGGER = 2; // sentences whose cue quotes the same trigger
export const NEAR_DUPLICATE = 0.6; // Jaccard similarity of the content words

const FORM_IDS = new Set(FORMS.map((f) => f.id));
const COMPOUND_IDS = new Set(FORMS.filter((f) => f.kind === 'compound').map((f) => f.id));

// Verbs whose auxiliary depends on the meaning (« a passé un examen » / « est passé par Paris »).
// For them a sentence stores which auxiliary it needs, in the compound forms, and the meaning
// must force it. Every other verb has one auxiliary, fixed by the verb itself (verbs.js).
export const AUX_VERBS = new Set(['passer']);
const AUXILIARIES = ['avoir', 'être'];

// The persons a verb has (the conjugator returns null for the missing ones: « falloir » has « il » only).
export const personsOfVerbs = (conj, verbs) => [0, 1, 2, 3, 4, 5].filter((p) => verbs.some((v) => conj.conjugate(v, 'ind.present', { person: p })));

// The answers the app accepts for a candidate or shipped sentence, computed, never taken from the writer.
export const answersOf = (conj, c) => conj.conjugate(c.verb, c.form, { person: c.person, gender: c.gender ?? null, number: c.number ?? null }, c.aux ? { aux: c.aux } : {});
const VOCAB_SET = new Set(VOCAB.map((e) => e.lemma));

// File-name form of a pattern's model verb: « être » → etre, « s'arrêter » → s-arreter.
export const slugOf = (model) => stripDiacritics(model).toLowerCase().replace(/[^a-z]+/g, '-');

// « Hier, nous [avons parlé] de toi. » → { text: 'Hier, nous ___ de toi.', answer: 'avons parlé' }
export function splitMarked(marked) {
  const m = /^([^[\]]*)\[([^[\]]+)\]([^[\]]*)$/.exec(String(marked ?? ''));
  if (!m) return null;
  return { text: `${m[1]}${BLANK}${m[3]}`, answer: m[2] };
}
export const fillBlank = (text, answer) => text.replace(BLANK, answer);

// Words that elide before a vowel sound, and words that may stand between a
// subject pronoun and the verb.
const ELIDABLE = new Set(['je', 'me', 'te', 'se', 'le', 'la', 'ne', 'de', 'que', 'ce', 'jusque', 'lorsque', 'puisque', 'quoique']);
const CLITICS = new Set(['ne', "n'", 'me', "m'", 'te', "t'", 'se', "s'", 'le', 'la', "l'", 'les', 'lui', 'leur', 'y', 'en']);
// What may not stand directly before the blank of a reflexive verb (« nous » and « vous » may: they are the subject).
const PRE_VERB_CLITICS = new Set(['me', "m'", 'te', "t'", 'se', "s'", 'le', 'la', "l'", 'les', 'lui', 'leur', 'y', 'en']);
const PRONOUN_PERSON = { je: [0], "j'": [0], tu: [1], il: [2], elle: [2], on: [2], nous: [3], vous: [4], ils: [5], elles: [5] };
const PRONOUN_GENDER = { il: 'm', ils: 'm', elle: 'f', elles: 'f' };

// Tokens of the text before the blank, apostrophes kept on the elided word
// (« qu'il n' » → qu', il, n').
function tokensBefore(before) {
  return before.normalize('NFC').toLocaleLowerCase('fr').replace(/[’]/g, "'")
    .replace(/'/g, "' ").split(/[^\p{L}\p{N}'-]+/u).filter(Boolean);
}

// The word that governs the verb, read from the right: clitics are skipped;
// « nous » / « vous » count as object pronouns when another subject pronoun
// precedes them (« il nous ___ »).
function grammaticalSubject(tokens) {
  let i = tokens.length - 1;
  while (i >= 0 && CLITICS.has(tokens[i])) i--;
  const w = tokens[i];
  if ((w === 'nous' || w === 'vous') && i > 0) {
    let j = i - 1;
    while (j >= 0 && CLITICS.has(tokens[j])) j--;
    if (tokens[j] in PRONOUN_PERSON && tokens[j] !== 'nous' && tokens[j] !== 'vous') return { word: tokens[j], objectPronoun: w };
    return { word: w, maybeObject: true };
  }
  return { word: w ?? null };
}

function checkCue(cue, c, problems) {
  if (typeof cue !== 'string' || !cue) { problems.push('cue: missing'); return; }
  if (cue !== cue.normalize('NFC').trim() || /\s{2,}/.test(cue)) problems.push('cue: not trimmed NFC text with single spaces');
  if (cue.length > MAX_CUE) problems.push(`cue: longer than ${MAX_CUE} characters`);
  const name = formName(c.form);
  // Triggers: « quoted », joined by « + »; a grammatical condition may stand for one, with its
  // words quoted after it: « Si » + imparfait (« demandait »).
  const m = /^(« [^«»]+ »(?: \+ (?:« [^«»]+ »|[^:«»+()]+(?: \(« [^«»]+ »\))?))*) : ([^→]+) → (.+)$/.exec(cue);
  if (!m) { problems.push('cue: must read « déclencheur » : explication → forme'); return; }
  if (m[3] !== name) problems.push(`cue: must end with "→ ${name}"`);
  // What is quoted must be in the sentence, so the learner can find it there.
  const plain = (s) => s.toLocaleLowerCase('fr').replace(/[’]/g, "'").replace(/\s+/g, ' ');
  const sentence = plain(c.text);
  for (const [, quoted] of m[1].matchAll(/« ([^«»]+) »/g)) {
    let from = 0;
    for (const part of plain(quoted).split('…').map((p) => p.trim()).filter(Boolean)) {
      const at = sentence.indexOf(part, from);
      if (at < 0) { problems.push(`cue: « ${quoted} » is not in the sentence`); break; }
      from = at + part.length;
    }
  }
}

// The first quoted trigger of a cue, for counting how often a trigger is used.
export function triggerOf(cue) {
  return /« ([^«»]+) »/.exec(cue ?? '')?.[1].toLocaleLowerCase('fr').replace(/[’]/g, "'").replace(/^qu'/, 'que ').trim() ?? '';
}

/**
 * Checks one sentence. `c`: { pattern, form, verb, person (0..5), subject,
 * gender ('m'|'f'|null), number ('s'|'p'|null), text (with ___), lemmas, cue,
 * answer? (the form the writer put in the blank), menu? (lemmas offered) }.
 * `ctx`: { conj (conjugator), patterns (createPatterns result) }.
 * Returns the list of problems, empty when the sentence passes.
 */
export function checkSentence(c, { conj, patterns }) {
  const problems = [];
  const bad = (m) => { problems.push(m); };
  if (!FORM_IDS.has(c.form)) return [`form: unknown ${c.form}`];
  if (!conj.getVerb(c.verb)) return [`verb: unknown ${c.verb}`];
  if (patterns.of(c.verb) !== c.pattern) bad(`verb: ${c.verb} is not of pattern ${c.pattern}`);
  if (!Number.isInteger(c.person) || c.person < 0 || c.person > 5) return [...problems, `person: ${c.person}`];
  if (![null, 'm', 'f'].includes(c.gender)) bad(`gender: ${c.gender}`);
  if (![null, 's', 'p'].includes(c.number)) bad(`number: ${c.number}`);

  // Text and blank.
  const t = c.text;
  if (typeof t !== 'string' || t.split(BLANK).length !== 2) return [...problems, 'text: exactly one blank ___ is required'];
  if (/_/.test(t.replace(BLANK, ''))) bad('text: stray underscore');
  if (t !== t.normalize('NFC')) bad('text: not NFC');
  if (t !== t.trim() || /\s{2,}/.test(t)) bad('text: not trimmed or double spaces');
  if (/[[\]{}]/.test(t)) bad('text: brackets left in');
  if (/’/.test(t)) bad("text: typographic apostrophe (data keeps the plain one, ')");
  if (!/[.!?…»]$/.test(t)) bad('text: no final punctuation');
  if (!/^[\p{Lu}«—–-]/u.test(t)) bad('text: does not start with a capital');
  const [before, after] = t.split(BLANK);
  if (!before.trim()) bad('blank: at the start of the sentence');
  else if (!/[ ']$/.test(before)) bad('blank: must follow a space or an apostrophe');
  if (after && !/^[ .,;:!?…]/.test(after)) bad('blank: must be followed by a space or punctuation (no inversion, no hyphen)');

  // The answers the app will accept, computed, never taken from the writer.
  // Auxiliary: only the verbs that need the meaning to decide, only in the compound forms.
  if (c.aux != null && !AUXILIARIES.includes(c.aux)) return [...problems, `aux: ${c.aux} is neither avoir nor être`];
  if (c.aux != null && !COMPOUND_IDS.has(c.form)) bad('aux: only a compound form has an auxiliary');
  else if (c.aux != null && !AUX_VERBS.has(c.verb)) bad(`aux: ${c.verb} has only the auxiliary the verb list gives`);
  else if (c.aux == null && AUX_VERBS.has(c.verb) && COMPOUND_IDS.has(c.form)) bad(`aux: ${c.verb} needs the auxiliary its meaning requires in a compound form`);
  const answers = answersOf(conj, c);
  if (!answers?.length) return [...problems, `no form of ${c.verb} ${c.form} for person ${c.person}`];
  if (c.answer != null && !answers.map(normalizeAnswer).includes(normalizeAnswer(c.answer))) {
    bad(`answer: the writer wrote "${c.answer}", the conjugator gives "${answers.join('" / "')}"`);
  }

  // Elision of the word before the blank, for every accepted answer.
  const tokens = tokensBefore(before);
  const prev = tokens[tokens.length - 1] ?? '';
  for (const a of answers) {
    const vowel = startsWithVowelSound(a);
    if (before.endsWith("'") && !vowel) bad(`elision: "${prev}" before "${a}"`);
    if (!before.endsWith("'") && vowel && ELIDABLE.has(prev)) bad(`elision: "${prev}" must elide before "${a}"`);
  }

  // Reflexive verbs: the pronoun is part of the blank (« me lève », « s'est arrêtée »; for nous
  // and vous too, after the subject word). Nothing else may stand between the subject (or « ne »)
  // and the blank, or the learner would see the pronoun twice, or an object pronoun in the middle.
  if (conj.getVerb(c.verb).pronominal && PRE_VERB_CLITICS.has(prev)) {
    bad(`reflexive: "${prev}" stands before the blank, but the pronoun belongs inside it`);
  }

  // Subject metadata against what the sentence shows.
  const subj = String(c.subject ?? '').normalize('NFC').toLocaleLowerCase('fr').replace(/[’]/g, "'").trim();
  if (!subj) bad('subject: missing');
  else if (!before.toLocaleLowerCase('fr').includes(subj)) bad(`subject: "${c.subject}" is not before the blank`);
  const g = grammaticalSubject(tokens);
  const persons = PRONOUN_PERSON[g.word];
  if (g.objectPronoun || (persons && !(g.maybeObject && !persons.includes(c.person)))) {
    if (!persons.includes(c.person)) bad(`subject: the verb follows "${g.word}", which is not person ${PERSON_CODES[c.person]}`);
    if (PRONOUN_GENDER[g.word] && c.gender !== PRONOUN_GENDER[g.word]) bad(`subject: "${g.word}" is ${PRONOUN_GENDER[g.word]}, metadata says ${c.gender}`);
  } else if (g.word !== 'qui') {
    // A noun subject (or « nous » / « vous » as object after one): third person,
    // unless it is coordinated with moi / toi.
    // Whole words only: « rendez-vous » is not « vous ».
    const withMoi = /(?<![\p{L}-])(moi|nous)(?![\p{L}-])/u.test(subj);
    const withToi = /(?<![\p{L}-])(toi|vous)(?![\p{L}-])/u.test(subj);
    const allowed = withMoi ? [3] : withToi ? [4] : [2, 5];
    if (!allowed.includes(c.person)) bad(`subject: "${c.subject}" cannot be person ${PERSON_CODES[c.person]}`);
  }
  const isOn = g.word === 'on';
  if ([0, 1, 2].includes(c.person) && !isOn && c.number !== 's') bad('number: must be "s" for a singular subject');
  if ([3, 5].includes(c.person) && c.number !== 'p') bad('number: must be "p" for nous / ils / elles');

  // Vocabulary.
  const lemmas = c.lemmas;
  if (!Array.isArray(lemmas) || lemmas.length < 2 || lemmas.length > 3 || new Set(lemmas).size !== lemmas.length) {
    bad('lemmas: 2 or 3 distinct lemmas are required');
  } else {
    for (const l of lemmas) {
      if (!VOCAB_SET.has(l)) bad(`lemmas: "${l}" is not in the vocabulary`);
      else if (!hasLemma(t, l)) bad(`lemmas: "${l}" is not in the sentence`);
      if (c.menu && !c.menu.includes(l)) bad(`lemmas: "${l}" was not offered for this sentence`);
    }
  }

  // Length, counted with the answer in place.
  const n = fillBlank(t, answers[0]).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  if (n < MIN_WORDS || n > MAX_WORDS) bad(`length: ${n} words (allowed ${MIN_WORDS}–${MAX_WORDS})`);

  checkCue(c.cue, c, problems);
  return problems;
}

const STOP = new Set(`le la les l un une des de du d à au aux et ou mais que qu qui ne n pas plus je j tu il elle on nous vous ils elles
  me m te t se s ce c ça en y dans sur pour avec par chez est a ai as mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs
  très si quand`.split(/\s+/));

// What a sentence is about: its words without the grammatical ones.
export function contentWords(text) {
  return new Set(wordsOf(text.replace(BLANK, ' ')).filter((w) => !STOP.has(w)));
}
export function similarity(a, b) {
  if (a.size < 4 || b.size < 4) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}
export const openingOf = (text) => wordsOf(text.replace(BLANK, ' ')).slice(0, 3).join(' ');
export const lemmaKey = (lemmas) => [...lemmas].sort().join(' + ');


/**
 * Checks across sentences. `sentences`: [{ id, pattern, form, verb, person,
 * text, lemmas, cue }]. Duplicates and near-duplicates are looked for inside a
 * pattern (all its forms), lemma combinations across everything.
 * `verbsOf(pattern)`: the verbs a pattern's sentences must be spread over.
 * Returns problems as strings.
 */
export function checkSet(sentences, { verbsOf, personsOf = () => [0, 1, 2, 3, 4, 5], balance = true }) {
  const problems = [];
  const combos = new Map();
  for (const s of sentences) {
    const k = lemmaKey(s.lemmas ?? []);
    if (combos.has(k)) problems.push(`${s.id}: same lemma combination as ${combos.get(k)} (${k})`);
    else combos.set(k, s.id);
  }
  const byPattern = Map.groupBy(sentences, (s) => s.pattern);
  for (const list of byPattern.values()) {
    const cw = list.map((s) => contentWords(s.text));
    const norm = list.map((s) => wordsOf(s.text).join(' '));
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      if (norm[i] === norm[j]) problems.push(`${list[i].id}: duplicate of ${list[j].id}`);
      else if (similarity(cw[i], cw[j]) >= NEAR_DUPLICATE) problems.push(`${list[i].id}: near-duplicate of ${list[j].id}`);
    }
    // An item is shorter than the verbs of a big pattern (6 sentences, 20 verbs): what is asked is
    // that across its seven forms every verb of the pattern turns up.
    if (balance) {
      const seen = new Set(list.map((s) => s.verb));
      for (const v of verbsOf(list[0].pattern)) if (!seen.has(v)) problems.push(`${list[0].pattern}: verb ${v} has no sentence in any form`);
    }
  }
  for (const [key, list] of Map.groupBy(sentences, (s) => `${s.pattern}|${s.form}`)) {
    const n = list.length;
    const count = (f) => { const m = new Map(); for (const s of list) m.set(f(s), (m.get(f(s)) ?? 0) + 1); return m; };
    for (const [o, k] of count((s) => openingOf(s.text))) {
      if (k > MAX_SAME_OPENING) problems.push(`${key}: ${k} sentences start with "${o}"`);
    }
    for (const [tr, k] of count((s) => triggerOf(s.cue))) {
      if (k > MAX_SAME_TRIGGER) problems.push(`${key}: ${k} cues quote « ${tr} »`);
    }
    if (!balance) continue;
    // Persons: each of the persons the pattern's verbs have gets its even share, rounded down or up
    // (6 sentences: one each; a verb like falloir has « il » only, so all its sentences are « il »).
    // Verbs: the same, so a pattern of 20 verbs shows each verb at most once per item.
    const persons = count((s) => s.person);
    const have = personsOf(list[0].pattern);
    for (const p of persons.keys()) if (!have.includes(p)) problems.push(`${key}: person ${PERSON_CODES[p]} does not exist for this pattern`);
    for (const p of have) {
      const k = persons.get(p) ?? 0;
      if (k < Math.floor(n / have.length) || k > Math.ceil(n / have.length)) problems.push(`${key}: person ${PERSON_CODES[p]} has ${k} of ${n} sentences`);
    }
    // Auxiliary of a verb that takes either: both must be well represented.
    if (list.some((s) => AUX_VERBS.has(s.verb) && COMPOUND_IDS.has(s.form))) {
      const auxes = count((s) => s.aux);
      for (const a of AUXILIARIES) {
        const k = auxes.get(a) ?? 0;
        if (k < Math.floor(n * 0.3)) problems.push(`${key}: auxiliary ${a} has ${k} of ${n} sentences`);
      }
    }
    const verbs = verbsOf(list[0].pattern);
    const perVerb = count((s) => s.verb);
    for (const v of verbs) {
      const k = perVerb.get(v) ?? 0;
      if (k < Math.floor(n / verbs.length) || k > Math.ceil(n / verbs.length)) problems.push(`${key}: verb ${v} has ${k} of ${n} sentences`);
    }
  }
  return problems;
}
