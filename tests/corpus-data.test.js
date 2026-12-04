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

test('a pattern with a corpus has every form, and each of its verbs in every form', () => {
  for (const p of acceptedPatterns()) {
    const acc = loadAccepted(p);
    for (const { id } of FORMS) {
      const verbs = new Set((acc.forms[id] ?? []).map((s) => s.verb));
      // Otherwise a learner who keeps only that verb would silently get generated sentences.
      for (const v of patterns.verbsOf(p)) assert.ok(verbs.has(v), `${p} ${id}: no sentence with ${v}`);
    }
  }
});
