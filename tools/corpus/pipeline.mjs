#!/usr/bin/env node
// The sentence corpus pipeline. Sentences are written, solved blind and
// reviewed by Claude subagents inside a Claude session (see README.md here);
// this tool does everything around them that must be mechanical: it hands out
// the work, checks what comes back, keeps the record and builds what ships.
//
//   plan         slots for the writers (verb, person, lemmas on offer)
//   ingest       writers' output -> mechanical checks -> state
//   solve-prep   blind batches for the solvers (sentence and infinitive only)
//   solve-merge  solvers' answers -> state
//   review-prep  batches for the language reviewers
//   review-merge reviewers' verdicts -> state
//   accept       the ITEM_SIZE sentences of each item, in their final order -> accepted/<pattern>.json
//   crop         cuts accepted items down to ITEM_SIZE (once, for the first 8 patterns)
//   rebalance    re-picks items that ship short so that they are balanced for their own length
//   build        accepted/ -> js/data/corpus/*.js and the proofreading file
//   status       counts per item;  stats: counts per stage and reason
//
// Files:
//   state/<pattern>.jsonl   every candidate ever written, with its fate (the record)
//   accepted/<pattern>.json what ships, in order (edit by hand after proofreading, then `build`)
//   work/                   hand-over files to and from the subagents (git-ignored)

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERBS } from '../../js/data/verbs.js';
import { FORMS, SIMPLE_FORM_IDS } from '../../js/data/forms.js';
import { PATTERN_MODELS, PATTERN_ALONE } from '../../js/data/patterns.js';
import { createPatterns, patternId } from '../../js/core/patterns.js';
import { createConjugator } from '../../js/core/conjugator.js';
import { normalizeAnswer } from '../../js/core/french.js';
import { formTitle } from '../../js/ui/strings.js';
import { VOCAB } from './vocab.mjs';
import {
  PERSON_CODES, ITEM_SIZE, MAX_SAME_OPENING, MAX_SAME_TRIGGER, NEAR_DUPLICATE,
  slugOf, splitMarked, fillBlank, checkSentence, contentWords, similarity, openingOf, triggerOf, lemmaKey,
  AUX_VERBS, answersOf, personsOfVerbs,
} from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const STATE = join(HERE, 'state');
const ACCEPTED = join(HERE, 'accepted');
const WORK = join(HERE, 'work');
const SHIPPED = join(ROOT, 'js', 'data', 'corpus');
const PROOF = join(HERE, 'proofreading');

export const patterns = createPatterns({ verbs: VERBS, models: PATTERN_MODELS, alone: PATTERN_ALONE, simpleFormIds: SIMPLE_FORM_IDS });
export const conj = createConjugator(VERBS);
const FORM_IDS = FORMS.map((f) => f.id);
const COMPOUND_IDS = new Set(FORMS.filter((f) => f.kind === 'compound').map((f) => f.id));

// The persons a pattern's verbs have: all six, except for an impersonal verb (falloir: « il » only).
export const personsOf = (pattern) => personsOfVerbs(conj, patterns.verbsOf(pattern));

// ── small helpers ──────────────────────────────────────────────────────────
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const writeJson = (p, v) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 1)}\n`); };

// Deterministic randomness: the same command gives the same files.
function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] == null ? true : argv[++i];
    else o._.push(argv[i]);
  }
  return o;
}

function requirePattern(model) {
  const id = patternId(model ?? '');
  if (!patterns.ids.includes(id)) throw new Error(`--pattern: unknown model verb "${model}" (see js/data/patterns.js)`);
  return id;
}

// ── state ──────────────────────────────────────────────────────────────────
// One candidate per line. status: mech-ok (awaiting the blind solve), solve-ok
// (awaiting the review), ok, or rejected at a stage: rej-mech, rej-solve, rej-review.
const statePath = (pattern) => join(STATE, `${slugOf(patterns.model(pattern))}.jsonl`);
export function loadState(pattern) {
  const p = statePath(pattern);
  return existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}
function saveState(pattern, list) {
  mkdirSync(STATE, { recursive: true });
  writeFileSync(statePath(pattern), list.map((c) => `${JSON.stringify(c)}\n`).join(''));
}
export function statePatterns() {
  if (!existsSync(STATE)) return [];
  const slugs = new Set(readdirSync(STATE).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6)));
  return patterns.ids.filter((id) => slugs.has(slugOf(patterns.model(id))));
}
const alive = (c) => !c.status.startsWith('rej-');
const acceptedPath = (pattern) => join(ACCEPTED, `${slugOf(patterns.model(pattern))}.json`);
export function loadAccepted(pattern) {
  const p = acceptedPath(pattern);
  return existsSync(p) ? readJson(p) : { pattern, forms: {} };
}
export function acceptedPatterns() {
  if (!existsSync(ACCEPTED)) return [];
  const slugs = new Set(readdirSync(ACCEPTED).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
  return patterns.ids.filter((id) => slugs.has(slugOf(patterns.model(id))));
}

// ── plan ───────────────────────────────────────────────────────────────────
// Soft hints that push writers towards different shapes of sentence.
const HINTS = [
  null, null, null, null, null, null,
  'phrase négative (seulement si le blanc reste d\'un seul tenant)',
  'question (sans inversion : « est-ce que » ou intonation)',
  'phrase longue (12 à 16 mots), avec une subordonnée',
  'phrase courte (6 à 8 mots)',
  'réplique de dialogue, ton familier',
  'le sujet est un nom ou un groupe nominal, pas un pronom',
];

// Lemmas offered to a slot: four from the lessons, four everyday ones, the
// least offered so far first, from different categories. Sentences about a
// state (être) get more adjectives on offer.
function makeMenus(offers, random, wantQualities) {
  const take = (src, n, chosenCats) => {
    const pool = shuffled(VOCAB.filter((e) => e.src === src), random)
      .sort((a, b) => (offers.get(a.lemma) ?? 0) - (offers.get(b.lemma) ?? 0));
    const out = [];
    for (const e of pool) {
      if (out.length === n) break;
      const sameCat = out.filter((x) => x.cat === e.cat).length;
      const limit = e.cat === 'qualities' ? wantQualities : e.cat === 'time' || e.cat === 'manner' ? 1 : 2;
      if (sameCat >= limit || chosenCats.filter((c) => c === e.cat).length >= limit + 1) continue;
      out.push(e);
    }
    for (const e of out) { offers.set(e.lemma, (offers.get(e.lemma) ?? 0) + 1); chosenCats.push(e.cat); }
    return out.map((e) => e.lemma);
  };
  const cats = [];
  return [...take('lesson', 4, cats), ...take('core', 4, cats)];
}

function plan(args) {
  const pattern = requirePattern(args.pattern);
  const round = Number(args.round ?? 1);
  const target = Number(args.target ?? ITEM_SIZE);
  const extra = Number(args.extra ?? 1.5); // write more than needed: a third to a half of the candidates are rejected
  const forms = args.forms ? String(args.forms).split(',') : FORM_IDS;
  const verbs = patterns.verbsOf(pattern);
  const model = patterns.model(pattern);
  const state = loadState(pattern);
  const random = rng(`${pattern}/${round}`);
  // Offers so far, across every pattern, so that all lemmas keep coming back.
  const offers = new Map();
  for (const p of statePatterns()) for (const c of loadState(p)) for (const l of c.menu ?? []) offers.set(l, (offers.get(l) ?? 0) + 1);
  const written = [];
  for (const form of forms) {
    // What the item has: once an item has been through `accept`, what ships plus what is still in
    // the pipeline. Spare `ok` sentences the variety caps left out do not count: they are what the
    // writers were not asked for (e.g. forty « si » + imparfait cues, only eight of which may ship).
    const shipped = new Set((loadAccepted(pattern).forms[form] ?? []).map((s) => s.id));
    const kept = state.filter((c) => c.form === form && alive(c) && (shipped.size === 0 || shipped.has(c.id) || c.status !== 'ok'));
    const need = Math.max(0, target - kept.length);
    if (need === 0) continue;
    const n = Math.ceil(need * extra) + (round > 1 ? 2 : 0);
    // Persons and verbs: fill what the item lacks most, then evenly.
    const deficitOrder = (keys, countOf) => {
      const counts = new Map(keys.map((k) => [k, countOf(k)]));
      const out = [];
      const order = shuffled(keys, random);
      while (out.length < n) {
        const k = order.reduce((best, x) => (counts.get(x) < counts.get(best) ? x : best), order[0]);
        out.push(k);
        counts.set(k, counts.get(k) + 1);
      }
      return shuffled(out, random);
    };
    const personList = deficitOrder(personsOf(pattern), (p) => kept.filter((c) => c.person === p).length);
    const verbList = deficitOrder(verbs, (v) => kept.filter((c) => c.verb === v).length);
    // A verb whose auxiliary depends on the meaning (passer): the slot fixes the auxiliary, so
    // that both are written, evenly, and the writer must make the meaning force it.
    const auxList = COMPOUND_IDS.has(form) && verbs.some((v) => AUX_VERBS.has(v))
      ? deficitOrder(['avoir', 'être'], (a) => kept.filter((c) => c.aux === a).length) : [];
    const slots = [];
    for (let i = 0; i < n; i++) {
      const hint = HINTS[Math.floor(random() * HINTS.length)];
      slots.push({
        slot: `${slugOf(model)}.${form}.r${round}.${String(i + 1).padStart(2, '0')}`,
        verb: verbList[i],
        person: PERSON_CODES[personList[i]],
        ...(auxList.length && AUX_VERBS.has(verbList[i]) ? { aux: auxList[i] } : {}),
        menu: makeMenus(offers, random, model === 'être' ? 2 : 1),
        ...(hint ? { hint } : {}),
      });
    }
    const dir = join(WORK, slugOf(model), `r${round}`);
    writeJson(join(dir, `${form}.slots.json`), { pattern, form, formName: formTitle(form), slots });
    written.push(`${form}: ${n} slots (item has ${kept.length} alive) -> ${join('tools/corpus/work', slugOf(model), `r${round}`, `${form}.slots.json`)}`);
  }
  console.log(written.join('\n') || 'nothing to plan: every item is at the target');
}

// ── ingest ─────────────────────────────────────────────────────────────────
// Reads a writer's sentences, attaches what the slot fixed (verb, person,
// menu), checks each mechanically and against what the state already holds.
function ingest(args) {
  const pattern = requirePattern(args.pattern);
  const round = Number(args.round ?? 1);
  const model = patterns.model(pattern);
  const dir = join(WORK, slugOf(model), `r${round}`);
  const state = loadState(pattern);
  const known = new Set(state.map((c) => c.id));
  const combos = new Set(statePatterns().flatMap((p) => (p === pattern ? state : loadState(p))).filter(alive).map((c) => lemmaKey(c.lemmas)));
  const aliveWords = state.filter(alive).map((c) => contentWords(c.text));
  let added = 0; let rejected = 0; let missing = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.slots.json')).sort()) {
    const { form, slots } = readJson(join(dir, file));
    const outPath = join(dir, file.replace('.slots.json', '.out.json'));
    if (!existsSync(outPath)) { console.log(`${form}: no output file yet`); continue; }
    const bySlot = new Map(readJson(outPath).map((o) => [o.slot, o]));
    for (const s of slots) {
      if (known.has(s.slot)) continue;
      const o = bySlot.get(s.slot);
      if (!o) { missing++; continue; }
      const c = toCandidate(o, { id: s.slot, pattern, form, round, verb: s.verb, person: PERSON_CODES.indexOf(s.person), menu: s.menu, aux: s.aux });
      const problems = c.problems ?? checkSentence(c, { conj, patterns });
      delete c.problems;
      if (!problems.length) {
        const k = lemmaKey(c.lemmas);
        const words = contentWords(c.text);
        if (combos.has(k)) problems.push(`lemmas: combination already used (${k})`);
        else if (aliveWords.some((w) => similarity(w, words) >= NEAR_DUPLICATE)) problems.push('near-duplicate of an earlier sentence');
        else { combos.add(k); aliveWords.push(words); }
      }
      c.status = problems.length ? 'rej-mech' : 'mech-ok';
      if (problems.length) { c.reasons = problems; rejected++; } else added++;
      state.push(c);
      known.add(c.id);
    }
  }
  saveState(pattern, state);
  console.log(`${model} r${round}: ${added} passed the mechanical checks, ${rejected} rejected, ${missing} slots without a sentence`);
}

// A writer's (or reviewer's) entry -> candidate. The marked sentence
// « … [forme] … » is split into the blanked text and the form the writer used.
function toCandidate(o, fixed) {
  const split = splitMarked(o.text);
  const c = {
    ...fixed,
    text: split?.text ?? String(o.text ?? ''),
    answer: split?.answer ?? null,
    subject: o.subject ?? null,
    gender: o.gender ?? null,
    number: o.number ?? null,
    lemmas: o.lemmas ?? [],
    cue: o.cue ?? null,
  };
  // The auxiliary a slot asked for is fixed by the slot; the writer's own is only for a fix.
  if (c.aux == null) delete c.aux;
  if (!split) c.problems = ['text: the verb form must be marked once with [square brackets]'];
  return c;
}

// ── blind solve ────────────────────────────────────────────────────────────
// The solver sees a sentence with its blank and the infinitive, nothing else:
// ids are opaque and the key that maps them back stays outside the repository
// (--private), where a solver has no reason to look.
function solvePrep(args) {
  const size = Number(args.size ?? 90);
  const tag = String(args.tag ?? 'solve');
  if (!args.private) throw new Error('--private <dir outside the repository> is required: it receives the id map');
  const all = statePatterns().flatMap((p) => loadState(p)).filter((c) => c.status === 'mech-ok');
  const order = shuffled(all, rng(`${tag}/${all.length}`));
  const map = {};
  const batches = [];
  order.forEach((c, i) => {
    const id = `q${String(i + 1).padStart(4, '0')}`;
    map[id] = c.id;
    const b = Math.floor(i / size);
    (batches[b] ??= []).push({ id, sentence: c.text, verb: c.verb });
  });
  writeJson(join(args.private, `${tag}.map.json`), map);
  batches.forEach((b, i) => writeJson(join(WORK, tag, `batch${String(i + 1).padStart(2, '0')}.in.json`), b));
  console.log(`${all.length} sentences in ${batches.length} batches -> tools/corpus/work/${tag}/batchNN.in.json (answers to batchNN.out.json)`);
}

// What is wrong with one solver's verdict on a candidate (empty list: the solver found the target
// form, named no other trained form as acceptable, and wrote an answer the conjugator gives).
export function solveReasons(c, v, conjugator = conj) {
  const also = (v.also ?? []).filter((f) => f !== v.best);
  const answers = answersOf(conjugator, c).map(normalizeAnswer);
  const reasons = [];
  if (v.best !== c.form) reasons.push(`solver chose ${v.best}`);
  if (also.length) reasons.push(`solver also accepts ${also.join(', ')}`);
  if (!reasons.length && !answers.includes(normalizeAnswer(v.answer ?? ''))) reasons.push(`solver wrote "${v.answer}" (person or subject unclear)`);
  return reasons;
}
const solveRecord = (v) => ({ best: v.best, answer: v.answer, also: (v.also ?? []).filter((f) => f !== v.best), ...(v.note ? { note: v.note } : {}) });

// The reasons to reject a candidate given the verdicts of its solvers (one per tag, undefined where
// a solver gave none); null when nothing can be said yet. A solver that answered and found a
// problem condemns the candidate even if the other one is missing.
export function judgeSolves(c, verdicts, tags = verdicts.map((_, i) => `solve${i + 1}`), conjugator = conj) {
  const reasons = verdicts.flatMap((v, i) => (v ? solveReasons(c, v, conjugator).map((x) => (verdicts.length > 1 ? `${tags[i]}: ${x}` : x)) : []));
  return !reasons.length && verdicts.some((v) => !v) ? null : reasons;
}

// --tag solve1,solve2: every candidate must have been solved under each tag (prepared before the
// merge, with different shuffles, and given to different solvers). It is kept only if ALL of them
// pass: Haiku solvers miss ambiguity one at a time, so two independent reads catch more of it.
// A candidate with an answer missing under one of the tags stays `mech-ok` and is not judged.
function solveMerge(args) {
  const tags = String(args.tag ?? 'solve').split(',');
  const runs = tags.map((tag) => {
    const map = readJson(join(args.private, `${tag}.map.json`));
    const dir = join(WORK, tag);
    const verdicts = new Map();
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.out.json'))) for (const v of readJson(join(dir, f))) verdicts.set(map[v.id], v);
    return { tag, ids: new Set(Object.values(map)), verdicts };
  });
  let ok = 0; let rej = 0; let none = 0;
  for (const p of statePatterns()) {
    const state = loadState(p);
    for (const c of state) {
      if (c.status !== 'mech-ok' || !runs.every((r) => r.ids.has(c.id))) continue;
      const vs = runs.map((r) => r.verdicts.get(c.id));
      const reasons = judgeSolves(c, vs, tags);
      if (!reasons) { none++; continue; }
      vs.forEach((v, i) => { if (v) c[i === 0 ? 'solve' : `solve${i + 1}`] = solveRecord(v); });
      if (reasons.length) { c.status = 'rej-solve'; c.reasons = reasons; rej++; } else { c.status = 'solve-ok'; ok++; }
    }
    saveState(p, state);
  }
  console.log(`blind solve ${tags.join(' + ')}: ${ok} kept, ${rej} rejected, ${none} without an answer`);
}

// ── language review ────────────────────────────────────────────────────────
function reviewPrep(args) {
  const size = Number(args.size ?? 80);
  const tag = String(args.tag ?? 'review');
  const all = statePatterns().flatMap((p) => loadState(p)).filter((c) => c.status === 'solve-ok')
    .sort((a, b) => (a.pattern + a.form).localeCompare(b.pattern + b.form) || a.id.localeCompare(b.id));
  const batches = [];
  all.forEach((c, i) => {
    const answers = answersOf(conj, c);
    (batches[Math.floor(i / size)] ??= []).push({
      id: c.id, form: formTitle(c.form), verb: c.verb, sentence: fillBlank(c.text, `[${answers[0]}]`), cue: c.cue, lemmas: c.lemmas,
    });
  });
  batches.forEach((b, i) => writeJson(join(WORK, tag, `batch${String(i + 1).padStart(2, '0')}.in.json`), b));
  console.log(`${all.length} sentences in ${batches.length} batches -> tools/corpus/work/${tag}/batchNN.in.json (verdicts to batchNN.out.json)`);
}

// Verdicts: ok (optionally with a corrected cue), reject, or fix: a corrected
// sentence, which is a NEW candidate and goes through the mechanical checks,
// the blind solve and a review by someone else like any other.
function reviewMerge(args) {
  const tag = String(args.tag ?? 'review');
  const dir = join(WORK, tag);
  const verdicts = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.out.json'))) for (const v of readJson(join(dir, f))) verdicts.set(v.id, v);
  let ok = 0; let rej = 0; let fixed = 0; let none = 0;
  for (const p of statePatterns()) {
    const state = loadState(p);
    const ids = new Set(state.map((c) => c.id));
    for (const c of [...state]) {
      if (c.status !== 'solve-ok') continue;
      const v = verdicts.get(c.id);
      if (!v) { none++; continue; }
      c.review = { verdict: v.verdict, ...(v.problems?.length ? { problems: v.problems } : {}), ...(v.note ? { note: v.note } : {}) };
      if (v.verdict === 'ok') {
        if (v.cue && v.cue !== c.cue) {
          const withCue = { ...c, cue: v.cue };
          if (checkSentence(withCue, { conj, patterns }).length === 0) { c.review.cueWas = c.cue; c.cue = v.cue; }
        }
        c.status = 'ok'; ok++;
        continue;
      }
      c.status = 'rej-review'; c.reasons = v.problems?.length ? v.problems : ['unspecified']; rej++;
      if (v.verdict === 'fix' && v.text && !ids.has(`${c.id}.fix`)) {
        const child = toCandidate({ text: v.text, subject: v.subject ?? c.subject, gender: c.gender, number: c.number, lemmas: c.lemmas, cue: v.cue ?? c.cue },
          { id: `${c.id}.fix`, pattern: c.pattern, form: c.form, round: c.round, verb: c.verb, person: c.person, menu: c.menu, aux: c.aux, fixOf: c.id });
        const problems = child.problems ?? checkSentence(child, { conj, patterns });
        delete child.problems;
        child.status = problems.length ? 'rej-mech' : 'mech-ok';
        if (problems.length) child.reasons = problems;
        state.push(child); ids.add(child.id); fixed++;
      }
    }
    saveState(p, state);
  }
  console.log(`review ${tag}: ${ok} accepted, ${rej} rejected (${fixed} of them came back corrected, as new candidates), ${none} without a verdict`);
}

// ── accept: choose and order ───────────────────────────────────────────────
// An item ships ITEM_SIZE (6) sentences. They are picked among the `ok` ones so that the item is
// even and varied. Hard limits: only persons the pattern's verbs have, no person or verb more
// than its even share rounded up (6 sentences: one of each person; a pattern of 20 verbs: no verb
// twice), no more than MAX_SAME_OPENING with the same three first words or MAX_SAME_TRIGGER
// with the same trigger. Among what is allowed the lowest score wins:
//   - a verb already used in the other forms of the pattern (an item is too short to show every
//     verb, so the seven forms together must),
//   - a verb or trigger already in this item,
//   - lemmas already used in the rest of the corpus (so that vocabulary is spread, not repeated),
//   - a sentence the blind solver hesitated about (it left a note even though it passed),
//   - for a verb with two auxiliaries, the auxiliary already in this item.
// Ties keep the order of `pool`. `kept` are sentences already in the item. Returns the sentences
// added, in the order of `pool`; fewer than needed if the limits leave no candidate.
export function choose(kept, pool, target, ctx) {
  let best = [];
  for (let attempt = 0; attempt < CHOOSE_ATTEMPTS && kept.length + best.length < target; attempt++) {
    const got = chooseOnce(kept, pool, target, ctx, attempt === 0 ? () => 0 : rng(`choose/${attempt}`));
    if (got.length > best.length) best = got;
  }
  return best.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
}
// An item that cannot reach `target` ships shorter, and then the caps (no verb or person above
// its even share) must hold for the length it ships, not for 6: a cap of 3 per verb on an item of
// 4 with 2 verbs lets one verb take 3 of 4. So when the pick falls short, pick again for each
// smaller size until one is reached in full. Returns the sentences chosen, in the order of `pool`.
export function chooseShort(pool, target, ctx) {
  for (let t = Math.min(target, pool.length); t > 0; t--) {
    const got = choose([], pool, t, ctx);
    if (got.length === t) return got;
  }
  return [];
}

// A greedy pick can paint itself into a corner (two sentences taking the two allowed « si » cues
// that another person needed). The first attempt is plain greedy; if it ends short, later ones
// shake the scores a little (deterministically) and the best result is kept.
const CHOOSE_ATTEMPTS = 60;
const JITTER = 4;

function chooseOnce(kept, pool, target, { verbs, persons, verbUse = new Map(), lemmaUse = new Map() }, random) {
  const chosen = [...kept];
  const picked = [];
  const count = (f, v) => chosen.filter((c) => f(c) === v).length;
  const maxEach = (n) => Math.ceil(target / n);
  const jitter = pool.map(() => random() * JITTER);
  while (chosen.length < target) {
    let best = -1; let bestScore = Infinity;
    pool.forEach((c, i) => {
      if (picked.includes(i) || !persons.includes(c.person)) return;
      if (count((x) => x.person, c.person) >= maxEach(persons.length)) return;
      if (count((x) => x.verb, c.verb) >= maxEach(verbs.length)) return;
      if (count((x) => openingOf(x.text), openingOf(c.text)) >= MAX_SAME_OPENING) return;
      if (count((x) => triggerOf(x.cue), triggerOf(c.cue)) >= MAX_SAME_TRIGGER) return;
      // The person count comes first: the cap alone lets a pattern with 5 persons fill 2, 2, 2, 0, 0.
      const score = count((x) => x.person, c.person) * 10 + (verbUse.get(c.verb) ?? 0) * 5 + count((x) => x.verb, c.verb) * 3
        + count((x) => triggerOf(x.cue), triggerOf(c.cue)) * 2
        + c.lemmas.reduce((sum, l) => sum + (lemmaUse.get(l) ?? 0), 0) * 0.3
        + (c.solve?.note || c.solve2?.note ? 3 : 0) + (c.aux ? count((x) => x.aux, c.aux) * 4 : 0) + jitter[i];
      if (score < bestScore) { bestScore = score; best = i; }
    });
    if (best < 0) break;
    picked.push(best);
    chosen.push(pool[best]);
  }
  return picked.map((i) => pool[i]);
}

// How often each lemma is used in the accepted files (of the patterns given), and each verb in a
// pattern's other forms.
function lemmaUseOf(patternIds) {
  const use = new Map();
  for (const p of patternIds) for (const list of Object.values(loadAccepted(p).forms)) for (const s of list) for (const l of s.lemmas) use.set(l, (use.get(l) ?? 0) + 1);
  return use;
}
const verbUseOf = (acc, exceptForm) => {
  const use = new Map();
  for (const [f, list] of Object.entries(acc.forms)) if (f !== exceptForm) for (const s of list) use.set(s.verb, (use.get(s.verb) ?? 0) + 1);
  return use;
};

// Final order of an item: each next sentence is the one least like the last
// few (verb, person, lemmas, opening), so that they interleave.
function arrange(list, random) {
  const rest = shuffled(list, random);
  const out = [];
  while (rest.length) {
    const recent = out.slice(-4);
    let best = 0; let bestScore = Infinity;
    rest.forEach((c, i) => {
      let score = 0;
      recent.forEach((r, k) => {
        const w = k + 1; // the most recent weighs most
        if (r.verb === c.verb) score += 6 * w;
        if (r.person === c.person) score += 3 * w;
        if (triggerOf(r.cue) === triggerOf(c.cue)) score += 3 * w;
        if (openingOf(r.text) === openingOf(c.text)) score += 4 * w;
        score += 2 * w * c.lemmas.filter((l) => r.lemmas.includes(l)).length;
      });
      if (score < bestScore) { bestScore = score; best = i; }
    });
    out.push(rest.splice(best, 1)[0]);
  }
  return out;
}

const shipFields = (c) => ({ id: c.id, text: c.text, verb: c.verb, person: c.person, ...(c.aux ? { aux: c.aux } : {}), subject: c.subject, gender: c.gender, number: c.number, lemmas: c.lemmas, cue: c.cue });

// Sentences already accepted keep their place (the learner's cursor counts
// positions); new ones are appended, arranged among themselves.
function accept(args) {
  const target = Number(args.target ?? ITEM_SIZE);
  const lemmaUse = lemmaUseOf(acceptedPatterns());
  for (const pattern of args.pattern ? [requirePattern(args.pattern)] : statePatterns()) {
    const state = loadState(pattern);
    const acc = loadAccepted(pattern);
    const verbs = patterns.verbsOf(pattern);
    const lines = [];
    for (const form of FORM_IDS) {
      const have = acc.forms[form] ?? [];
      const haveIds = new Set(have.map((s) => s.id));
      const ok = state.filter((c) => c.form === form && c.status === 'ok' && !haveIds.has(c.id));
      const fresh = choose(have, ok, target, { verbs, persons: personsOf(pattern), verbUse: verbUseOf(acc, form), lemmaUse });
      const added = arrange(fresh, rng(`${pattern}/${form}/${have.length}`)).map(shipFields);
      for (const s of added) for (const l of s.lemmas) lemmaUse.set(l, (lemmaUse.get(l) ?? 0) + 1);
      if (have.length + added.length) acc.forms[form] = [...have, ...added];
      lines.push(`${form}: ${have.length + added.length} accepted (${added.length} new, ${ok.length - added.length} spare)`);
    }
    writeJson(acceptedPath(pattern), acc);
    console.log(`${patterns.model(pattern)}\n  ${lines.join('\n  ')}`);
  }
}

// Re-picks every accepted item shorter than `target` from its accepted sentences and the spares,
// with chooseShort, so that a short item is balanced for its own length. Survivors keep their
// order; sentences taken from the spares go after them. Used once before the first release of a
// pattern: afterwards positions are the learner's cursors and nothing is re-picked.
function rebalance(args) {
  const target = Number(args.target ?? ITEM_SIZE);
  const lemmaUse = lemmaUseOf(acceptedPatterns());
  for (const pattern of args.pattern ? [requirePattern(args.pattern)] : acceptedPatterns()) {
    const acc = loadAccepted(pattern);
    const state = loadState(pattern);
    const byId = new Map(state.map((c) => [c.id, c]));
    const lines = [];
    for (const form of FORM_IDS) {
      const have = acc.forms[form] ?? [];
      if (!have.length || have.length >= target) continue;
      const haveIds = new Set(have.map((s) => s.id));
      const pool = [...have.map((s) => byId.get(s.id) ?? s), ...state.filter((c) => c.form === form && c.status === 'ok' && !haveIds.has(c.id))];
      const ctx = { verbs: patterns.verbsOf(pattern), persons: personsOf(pattern), verbUse: verbUseOf(acc, form), lemmaUse };
      const keep = chooseShort(pool, target, ctx);
      if (!keep.length) continue;
      const kept = have.filter((s) => keep.some((c) => c.id === s.id));
      const added = arrange(keep.filter((c) => !haveIds.has(c.id)), rng(`${pattern}/${form}/rebalance`)).map(shipFields);
      acc.forms[form] = [...kept, ...added];
      lines.push(`${form}: ${have.length} -> ${acc.forms[form].length}`);
    }
    if (lines.length) { writeJson(acceptedPath(pattern), acc); console.log(`${patterns.model(pattern)}  ${lines.join('  ')}`); }
  }
}

// Cuts every accepted item down to `target` sentences (the item size), choosing as accept does and
// keeping the survivors in their existing order. The others stay in the state as spares. Used once
// to bring the first 8 patterns, written at 60 per item, down to 6.
function crop(args) {
  const target = Number(args.target ?? ITEM_SIZE);
  const lemmaUse = new Map();
  for (const pattern of args.pattern ? [requirePattern(args.pattern)] : acceptedPatterns()) {
    const acc = loadAccepted(pattern);
    const byId = new Map(loadState(pattern).map((c) => [c.id, c])); // the state's copy carries the solver's notes
    const verbs = patterns.verbsOf(pattern);
    const verbUse = new Map();
    const lines = [];
    for (const form of FORM_IDS) {
      const have = acc.forms[form] ?? [];
      if (have.length > target) {
        const pool = have.map((s) => byId.get(s.id) ?? s);
        const keep = new Set(choose([], pool, target, { verbs, persons: personsOf(pattern), verbUse, lemmaUse }).map((c) => c.id));
        acc.forms[form] = have.filter((s) => keep.has(s.id));
      }
      for (const s of acc.forms[form] ?? []) {
        verbUse.set(s.verb, (verbUse.get(s.verb) ?? 0) + 1);
        for (const l of s.lemmas) lemmaUse.set(l, (lemmaUse.get(l) ?? 0) + 1);
      }
      lines.push(`${form}: ${have.length} -> ${(acc.forms[form] ?? []).length}`);
    }
    writeJson(acceptedPath(pattern), acc);
    console.log(`${patterns.model(pattern)} (${verbs.length} verb${verbs.length > 1 ? 's' : ''}, ${verbs.filter((v) => verbUse.has(v)).length} met)  ${lines.join('  ')}`);
  }
}

// ── build: what ships, and the proofreading file ───────────────────────────
// A shipped sentence: t (text with ___), v (verb), p (person 0..5), c (cue),
// g / n only when the sentence fixes gender or number, x (the auxiliary) only for a verb that
// takes either (passer).
export function renderModule(acc) {
  const forms = {};
  for (const form of FORM_IDS) {
    if (!acc.forms[form]?.length) continue;
    forms[form] = acc.forms[form].map((s) => ({ t: s.text, v: s.verb, p: s.person, ...(s.aux ? { x: s.aux } : {}), ...(s.gender ? { g: s.gender } : {}), ...(s.number ? { n: s.number } : {}), c: s.cue }));
  }
  const body = Object.entries(forms).map(([f, list]) => `    '${f}': [\n${list.map((s) => `      ${JSON.stringify(s)},`).join('\n')}\n    ],`).join('\n');
  return `// GENERATED by tools/corpus/pipeline.mjs build from tools/corpus/accepted/. Do not edit:\n`
    + `// change the accepted file, then run \`npm run corpus -- build\` and \`npm run sw\`.\n`
    + `// The order of the sentences is the order they are shown in: never reorder.\n`
    + `export default {\n  pattern: ${JSON.stringify(acc.pattern)},\n  forms: {\n${body}\n  },\n};\n`;
}
export function renderIndex(list) {
  const names = list.map((p) => slugOf(patterns.model(p)));
  return `// GENERATED by tools/corpus/pipeline.mjs build. One module per conjugation pattern that has a sentence corpus.\n`
    + names.map((n, i) => `import p${i} from './${n}.js';\n`).join('')
    + `\nexport const CORPUS = [${names.map((_, i) => `p${i}`).join(', ')}];\n`;
}
export function renderProof(acc) {
  const model = patterns.model(acc.pattern);
  const out = [`# ${model}${patterns.verbsOf(acc.pattern).length > 1 ? ` (${patterns.verbsOf(acc.pattern).join(', ')})` : ''}`, ''];
  for (const form of FORM_IDS) {
    const list = acc.forms[form] ?? [];
    if (!list.length) continue;
    out.push(`## ${formTitle(form)} (${list.length})`, '');
    list.forEach((s, i) => {
      const answers = answersOf(conj, { ...s, form });
      out.push(`${i + 1}. ${fillBlank(s.text, `**${answers.join(' / ')}**`)}  `, `   *${s.verb}${s.aux ? ` (${s.aux})` : ''} · ${PERSON_CODES[s.person]} · ${s.cue}*  `, `   \`${s.id}\` · ${s.lemmas.join(', ')}`);
    });
    out.push('');
  }
  return `${out.join('\n')}`;
}
export function shippedFiles() {
  const list = acceptedPatterns();
  const files = new Map(list.map((p) => [join(SHIPPED, `${slugOf(patterns.model(p))}.js`), renderModule(loadAccepted(p))]));
  files.set(join(SHIPPED, 'index.js'), renderIndex(list));
  return files;
}
function build() {
  let bytes = 0;
  for (const [path, text] of shippedFiles()) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); bytes += Buffer.byteLength(text); }
  mkdirSync(PROOF, { recursive: true });
  for (const p of acceptedPatterns()) writeFileSync(join(PROOF, `${slugOf(patterns.model(p))}.md`), renderProof(loadAccepted(p)));
  console.log(`built js/data/corpus (${(bytes / 1024).toFixed(1)} KB) and tools/corpus/proofreading/`);
}

// ── status and statistics ──────────────────────────────────────────────────
function status() {
  for (const p of statePatterns()) {
    const state = loadState(p);
    const acc = loadAccepted(p);
    console.log(patterns.model(p));
    for (const form of FORM_IDS) {
      const of = (s) => state.filter((c) => c.form === form && c.status === s).length;
      console.log(`  ${form.padEnd(14)} written ${String(state.filter((c) => c.form === form).length).padStart(3)}  awaiting solve ${of('mech-ok')}  awaiting review ${of('solve-ok')}  ok ${of('ok')}  accepted ${(acc.forms[form] ?? []).length}`);
    }
  }
}

// Why a candidate was rejected, as a short category.
function category(c) {
  const r = (c.reasons ?? [])[0] ?? '';
  if (c.status === 'rej-mech') return r.split(':')[0];
  if (c.status === 'rej-solve') return r.startsWith('solver chose') ? `other form fits better (${r.slice(13)})` : r.startsWith('solver also') ? 'another form equally acceptable' : 'answer differs (person / subject unclear)';
  return (c.reasons ?? []).join(' + ');
}
export function stats() {
  const rows = [];
  for (const p of statePatterns()) {
    const state = loadState(p);
    const acc = loadAccepted(p);
    const n = (f) => state.filter(f).length;
    const reasons = {};
    for (const c of state.filter((x) => !alive(x))) {
      const k = `${c.status.slice(4)}: ${category(c)}`;
      reasons[k] = (reasons[k] ?? 0) + 1;
    }
    rows.push({
      pattern: patterns.model(p),
      written: n(() => true),
      rejMech: n((c) => c.status === 'rej-mech'),
      rejSolve: n((c) => c.status === 'rej-solve'),
      rejReview: n((c) => c.status === 'rej-review'),
      pending: n((c) => c.status === 'mech-ok' || c.status === 'solve-ok'),
      ok: n((c) => c.status === 'ok'),
      accepted: Object.values(acc.forms).reduce((s, l) => s + l.length, 0),
      perForm: Object.fromEntries(FORM_IDS.map((f) => [f, {
        written: n((c) => c.form === f), rejMech: n((c) => c.form === f && c.status === 'rej-mech'),
        rejSolve: n((c) => c.form === f && c.status === 'rej-solve'), rejReview: n((c) => c.form === f && c.status === 'rej-review'),
        ok: n((c) => c.form === f && c.status === 'ok'), accepted: (acc.forms[f] ?? []).length,
      }])),
      reasons,
    });
  }
  return rows;
}
function printStats() {
  for (const r of stats()) {
    console.log(`${r.pattern}: written ${r.written}, rejected mechanically ${r.rejMech}, by the blind solve ${r.rejSolve}, by the review ${r.rejReview}, pending ${r.pending}, ok ${r.ok}, accepted ${r.accepted}`);
    for (const [f, x] of Object.entries(r.perForm)) console.log(`  ${f.padEnd(14)} written ${x.written}, mech -${x.rejMech}, solve -${x.rejSolve}, review -${x.rejReview}, ok ${x.ok}, accepted ${x.accepted}`);
    for (const [k, v] of Object.entries(r.reasons).sort((a, b) => b[1] - a[1])) console.log(`    ${String(v).padStart(4)}  ${k}`);
  }
}

const COMMANDS = {
  plan, ingest, 'solve-prep': solvePrep, 'solve-merge': solveMerge, 'review-prep': reviewPrep, 'review-merge': reviewMerge,
  accept, crop, rebalance, build, status, stats: printStats,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!COMMANDS[cmd]) { console.error(`Usage: node tools/corpus/pipeline.mjs <${Object.keys(COMMANDS).join('|')}> [--pattern <model verb>] …`); process.exit(2); }
  try { COMMANDS[cmd](parseArgs(rest)); } catch (e) { console.error(e.message); process.exit(1); }
}
