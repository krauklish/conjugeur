#!/usr/bin/env node
// Validates the sentence corpus: tools/corpus/accepted/ (the source) and
// js/data/corpus/ (what ships, generated from it).
// Usage: node tools/validate-corpus.mjs   (exit 1 on any error)
//
// Mechanical only: one blank, the conjugator has a form for it, elision before
// the blank, subject metadata, lemmas present, length, cue format, duplicates
// and near-duplicates, lemma combinations, balance of persons and verbs. That
// a sentence forces its form and is good French is established when it is
// written (blind solve and language review, see tools/corpus/README.md).

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FORMS } from '../js/data/forms.js';
import { checkSentence, checkSet, ITEM_SIZE } from './corpus/lib.mjs';
import { patterns, conj, personsOf, acceptedPatterns, loadAccepted, shippedFiles } from './corpus/pipeline.mjs';

// accepted: [{ pattern, forms }] (default: the files on disk).
// Returns { errors, warnings, count }.
export function validateCorpus(accepted = acceptedPatterns().map(loadAccepted)) {
  const errors = [];
  const warnings = [];
  const all = [];
  const ids = new Set();
  for (const acc of accepted) {
    const model = patterns.model(acc.pattern);
    if (!model) { errors.push(`${acc.pattern}: unknown pattern`); continue; }
    for (const { id: form } of FORMS) {
      const list = acc.forms[form] ?? [];
      if (list.length === 0) errors.push(`${model} ${form}: no sentences (a pattern ships with all its forms or not at all)`);
      else if (list.length < ITEM_SIZE) warnings.push(`${model} ${form}: ${list.length} sentences, fewer than ${ITEM_SIZE}`);
      for (const s of list) {
        if (ids.has(s.id)) errors.push(`${s.id}: id used twice`);
        ids.add(s.id);
        const c = { ...s, pattern: acc.pattern, form };
        for (const p of checkSentence(c, { conj, patterns })) errors.push(`${s.id}: ${p}`);
        all.push(c);
      }
    }
    for (const form of Object.keys(acc.forms)) if (!FORMS.some((f) => f.id === form)) errors.push(`${model}: unknown form ${form}`);
  }
  errors.push(...checkSet(all, { verbsOf: patterns.verbsOf, personsOf }));
  return { errors, warnings, count: all.length };
}

// The shipped modules must be exactly what `build` writes from accepted/.
export function staleShipped() {
  const stale = [];
  for (const [path, text] of shippedFiles()) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) stale.push(path);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { errors, warnings, count } = validateCorpus();
  for (const p of staleShipped()) errors.push(`${p}: stale, run \`npm run corpus -- build\` then \`npm run sw\``);
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.error(`error: ${e}`);
  console.log(`corpus: ${count} sentences in ${acceptedPatterns().length} patterns, ${errors.length} errors, ${warnings.length} warnings`);
  if (errors.length) process.exit(1);
}
