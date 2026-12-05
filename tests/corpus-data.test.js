// The corpus that ships: js/data/corpus/, generated from tools/corpus/accepted/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERBS } from '../js/data/verbs.js';
import { FORMS } from '../js/data/forms.js';
import { CORPUS } from '../js/data/corpus/index.js';
import { createCorpus, BLANK } from '../js/core/corpus.js';
import { createChecker } from '../js/core/checker.js';
import { validateCorpus, staleShipped } from '../tools/validate-corpus.mjs';
import { patterns, acceptedPatterns, loadAccepted } from '../tools/corpus/pipeline.mjs';

test('the accepted sentences pass every mechanical check', () => {
  const { errors } = validateCorpus();
  assert.deepEqual(errors, []);
});

test('js/data/corpus is what the build writes from tools/corpus/accepted', () => {
  assert.deepEqual(staleShipped(), [], 'run `npm run corpus -- build`, then `npm run sw`');
  assert.deepEqual(CORPUS.map((p) => p.pattern), acceptedPatterns());
});

test('every shipped sentence builds an exercise the checker accepts', () => {
  const corpus = createCorpus({ packs: CORPUS, verbs: VERBS });
  const checker = createChecker({ verbs: VERBS });
  for (const pack of CORPUS) {
    for (const [formId, list] of Object.entries(pack.forms)) {
      list.forEach((s, i) => {
        const ex = corpus.build(pack.pattern, formId, i);
        assert.equal(`${ex.before}${BLANK}${ex.after}`, s.t);
        assert.equal(patterns.of(ex.infinitive), pack.pattern);
        for (const a of ex.answers) assert.equal(checker.check(ex, a).verdict, 'correct', `${pack.pattern} ${formId} #${i}`);
      });
    }
  }
});

// An item that could not reach 6 after 4 writing rounds ships short and the pull request says so;
// but never fewer than 3, or the corpus would barely rotate.
test('a pattern with a corpus has every form with 3 to 6 sentences, and every verb in some form', () => {
  for (const p of acceptedPatterns()) {
    const acc = loadAccepted(p);
    const met = new Set();
    for (const { id } of FORMS) {
      const list = acc.forms[id] ?? [];
      assert.ok(list.length >= 3 && list.length <= 6, `${p} ${id}: ${list.length} sentences`);
      for (const s of list) met.add(s.verb);
    }
    // An item is too short for a pattern of 20 verbs: the seven forms together must show them all,
    // otherwise a learner who keeps only that verb would never see a written sentence of it.
    for (const v of patterns.verbsOf(p)) assert.ok(met.has(v), `${p}: no sentence with ${v}`);
  }
});
