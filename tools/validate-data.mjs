#!/usr/bin/env node
// Validates js/data/verbs.js against js/data/forms.js. Zero dependencies.
// Usage: node tools/validate-data.mjs [--list] [--patterns]
import { SIMPLE_FORM_IDS } from '../js/data/forms.js';
import { VERBS } from '../js/data/verbs.js';
import { COMPLEMENTS } from '../js/data/complements.js';
import { PATTERN_MODELS, PATTERN_ALONE } from '../js/data/patterns.js';
import { createPatterns } from '../js/core/patterns.js';

const errors = [];
const err = (inf, msg) => errors.push(`${inf}: ${msg}`);
const LETTERS = /^[a-zàâäçéèêëîïôöùûüÿœæ]+$/;
const PERSONS = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];

// Explicit exceptions where French is genuinely irregular.
const PRESENT_EXC = { 3: ['sommes'], 4: ['êtes', 'faites', 'dites'] };
const SUBJ_EXEMPT = new Set(['être', 'avoir']);

function checkEndings(inf, id, row, endings, slots) {
  let stem = null;
  for (const i of slots) {
    const f = row[i];
    if (typeof f !== 'string') continue;
    if (!f.endsWith(endings[i])) { err(inf, `${id}[${i}] "${f}" should end in -${endings[i]}`); continue; }
    let s = f.slice(0, -endings[i].length);
    // Soft g / ç: « corrigeais », « commençais » before a/o only; before i the stem stays « corrig- », « commenc- ».
    if (/^[ao]/.test(endings[i])) s = s.replace(/ge$/, 'g').replace(/ç$/, 'c');
    if (stem === null) stem = s;
    else if (s !== stem) err(inf, `${id}[${i}] "${f}" stem "${s}" differs from "${stem}"`);
  }
}

const seen = new Set();
for (const v of VERBS) {
  const inf = v.inf ?? '(no inf)';
  if (seen.has(inf)) err(inf, 'duplicate inf');
  seen.add(inf);
  if (!['être', 'avoir'].includes(v.aux)) err(inf, `bad aux "${v.aux}"`);
  if (typeof v.pp !== 'string' || !v.pp) err(inf, 'empty pp');
  if (![1, 2, 3].includes(v.group)) err(inf, `bad group "${v.group}" (1, 2 or 3)`);
  if (v.group === 1 && !inf.endsWith('er')) err(inf, 'group 1 must end in -er');
  // 2e groupe: -ir with the -iss- infix (finir, finissons). partir, sentir… are group 3.
  if (v.group === 2 && !(inf.endsWith('ir') && v.simple?.['ind.present']?.[3]?.endsWith('issons'))) err(inf, 'group 2 must end in -ir and have nous -issons');
  // A reflexive verb is keyed by its reflexive infinitive, takes être, and the other way round.
  if (!!v.pronominal !== /^(se |s')/.test(inf)) err(inf, 'pronominal flag and « se / s\' » infinitive must go together');
  if (v.pronominal && v.aux !== 'être') err(inf, 'reflexive verbs take être');
  const keys = Object.keys(v.simple ?? {}).sort();
  const want = [...SIMPLE_FORM_IDS].sort();
  if (keys.join() !== want.join()) { err(inf, `simple keys [${keys}] != [${want}]`); continue; }
  const slots = v.impersonal ? [2] : [0, 1, 2, 3, 4, 5];

  for (const id of SIMPLE_FORM_IDS) {
    const row = v.simple[id];
    if (!Array.isArray(row) || row.length !== 6) { err(inf, `${id} must have 6 slots`); continue; }
    row.forEach((f, i) => {
      if (f === null) {
        if (!v.impersonal) err(inf, `${id}[${i}] is null but verb not impersonal`);
        else if (i === 2) err(inf, `${id}[2] must not be null`);
        return;
      }
      if (typeof f !== 'string') return err(inf, `${id}[${i}] not string/null`);
      if (v.impersonal && i !== 2) err(inf, `${id}[${i}] must be null (impersonal)`);
      if (!f || f !== f.toLowerCase() || f !== f.normalize('NFC') || !LETTERS.test(f))
        err(inf, `${id}[${i}] "${f}" invalid characters/case/normalization`);
    });
  }

  const s = v.simple;
  checkEndings(inf, 'ind.imparfait', s['ind.imparfait'], ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'], slots);
  checkEndings(inf, 'ind.futur', s['ind.futur'], ['rai', 'ras', 'ra', 'rons', 'rez', 'ront'], slots);
  checkEndings(inf, 'cond.present', s['cond.present'], ['rais', 'rais', 'rait', 'rions', 'riez', 'raient'], slots);
  // The conditionnel shares its stem with the futur: serai / serais, viendrai / viendrais.
  for (const i of slots) {
    const fu = s['ind.futur'][i], co = s['cond.present'][i];
    const fs = fu.slice(0, -['rai', 'ras', 'ra', 'rons', 'rez', 'ront'][i].length), cs = co.slice(0, -['rais', 'rais', 'rait', 'rions', 'riez', 'raient'][i].length);
    if (fs !== cs) err(inf, `cond.present[${i}] "${co}" stem differs from futur "${fu}"`);
  }
  const pr = s['ind.present'];
  if (!v.impersonal) {
    if (!pr[3].endsWith('ons') && !PRESENT_EXC[3].includes(pr[3])) err(inf, `ind.present nous "${pr[3]}"`);
    if (!pr[4].endsWith('ez') && !PRESENT_EXC[4].includes(pr[4])) err(inf, `ind.present vous "${pr[4]}"`);
    if (!pr[5].endsWith('nt')) err(inf, `ind.present ils "${pr[5]}"`);
  }
  if (!SUBJ_EXEMPT.has(inf)) {
    const sj = s['subj.present'];
    const ends = ['e', 'es', 'e', 'ions', 'iez', 'ent'];
    for (const i of slots) if (!sj[i].endsWith(ends[i])) err(inf, `subj.present[${i}] "${sj[i]}" should end in -${ends[i]}`);
    if (!v.impersonal && sj[0] !== sj[2]) err(inf, `subj.present je/il differ`);
  }
}
for (const req of ['être', 'avoir']) if (!seen.has(req)) err(req, 'required verb missing');

// Conjugation patterns (the review unit is pattern × form). A verb's pattern is
// derived from its tables: it is the model it conjugates like. Every verb must
// match a model, no model may be listed for nothing or twice, and a verb whose
// auxiliary changes with the meaning (a complement with `aux`) shares with no one.
const patterns = createPatterns({ verbs: VERBS, models: PATTERN_MODELS, alone: PATTERN_ALONE, simpleFormIds: SIMPLE_FORM_IDS });
for (const p of patterns.problems) errors.push(`pattern: ${p}`);
for (const [inf, list] of Object.entries(COMPLEMENTS)) {
  const mates = patterns.verbsOf(patterns.of(inf));
  if (list.some((c) => c.aux) && mates.length > 1) err(inf, `has complements that set the auxiliary, so it must be alone in its pattern (shares with ${mates.filter((m) => m !== inf).join(', ')}): add it to PATTERN_ALONE`);
}

if (process.argv.includes('--list')) {
  for (const v of VERBS) {
    console.log(`\n== ${v.inf}  (aux ${v.aux}, pp ${v.pp}${v.impersonal ? ', impersonal' : ''})`);
    const w = 15;
    console.log('      ' + SIMPLE_FORM_IDS.map((id) => id.padEnd(w)).join(''));
    PERSONS.forEach((p, i) => {
      console.log(p.padEnd(6) + SIMPLE_FORM_IDS.map((id) => String(v.simple[id]?.[i] ?? '—').padEnd(w)).join(''));
    });
  }
  console.log();
}

if (process.argv.includes('--patterns')) {
  for (const id of patterns.ids) console.log(`${patterns.model(id)}: ${patterns.verbsOf(id).join(', ')}`);
  console.log();
}

console.log(`${VERBS.length} verbs, ${SIMPLE_FORM_IDS.length} simple forms, ${patterns.ids.length} conjugation patterns checked.`);
if (errors.length) {
  console.error(`${errors.length} error(s):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log('OK');
