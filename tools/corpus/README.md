# Sentence corpus: how it is made

The corpus is the set of pre-written practice sentences that ship with the app
(`js/data/corpus/`), 6 per conjugation pattern × form (`ITEM_SIZE`; the first 8 patterns were written at 60 and cut to 6). They are written, tested and reviewed by
Claude subagents **inside a Claude Code session**; no script calls a model, and the app never
does. This folder holds everything needed to do it again for the next patterns:

```
briefs/writer.md     what a sentence writer is told
briefs/solver.md     what a blind solver is told
briefs/reviewer.md   what a language reviewer is told
vocab.mjs            the core vocabulary sentences are built around (lesson words from french-base + everyday B1 words)
lib.mjs              the mechanical checks (also used by tools/validate-corpus.mjs and the tests)
pipeline.mjs         hands out the work, checks what comes back, keeps the record, builds what ships
state/<pattern>.jsonl     the record: every candidate ever written and what happened to it
accepted/<pattern>.json   what ships, in its final order (the source of js/data/corpus/)
proofreading/<pattern>.md all accepted sentences per form with their answers, for the owner
work/                     hand-over files to and from subagents (git-ignored)
```

## Principles

1. **The model is never trusted for the answer.** A sentence stores its text with a blank, its
   verb, and the subject's person, gender and number. The accepted answers are computed by the
   app's conjugator at run time. The writer marks the form in the sentence only so that the
   pipeline can check it against the conjugator.
2. **The blank is one contiguous conjugated form**: nothing between auxiliary and participle, no
   inversion, correct elision before it.
3. **The context must force the form**: none of the other six trained forms may be equally
   correct. This is what the blind solve tests.
4. **Nobody grades their own work.** Writer, solver and reviewer are three different subagents;
   the solver sees only the blanked sentence and the infinitive. A sentence corrected by a reviewer
   is a new candidate and is solved and reviewed again, by others.
5. **Reject rather than lower the bar.** If an item cannot reach 6 good sentences, it ships with
   fewer and the report says so.

## Procedure for a pattern

`<model>` is the pattern's model verb as listed in `js/data/patterns.js` (`parler`, `être`,
`finir`…). Run the commands from the repository root; `npm run corpus -- <command>` is
`node tools/corpus/pipeline.mjs <command>`.

1. **Plan.** `npm run corpus -- plan --pattern <model> --round 1`
   writes one slots file per form to `work/<model>/r1/<form>.slots.json`: 9 slots by default (6 plus 50 %: a third to a half of the candidates are rejected),
   each with a verb of the pattern, a person and a menu of 8 lemmas (4 lesson words, 4 everyday
   ones, the least offered so far first). Verbs and persons are spread evenly.
2. **Write.** One subagent per form (general-purpose, fresh context, run in parallel). Prompt:
   read `tools/corpus/briefs/writer.md`, the slots file is X, write the JSON to
   `work/<model>/r1/<form>.out.json`, touch no other file. Before starting a new pattern, add its
   verbs and their constructions to rule 8 of the writer brief.
3. **Ingest.** `npm run corpus -- ingest --pattern <model> --round 1`
   runs the mechanical checks (`lib.mjs`) and records every candidate in `state/`:
   `mech-ok` or `rej-mech` with the reasons.
4. **Blind solve, twice.** Every sentence is solved by two independent solvers: run `solve-prep`
   twice with two tags (`--tag solve1`, `--tag solve2`: different batches and shuffles), and merge
   both with `solve-merge --tag solve1,solve2`; a sentence is kept only if both pass, and one that
   either leaves undecided is rejected. (Calibrated before use: Haiku solvers flagged 77 % and 63 % of
   30 known-ambiguous sentences and wrongly flagged 10 % of 30 accepted ones, 80 % and 13 % together;
   Sonnet as solver only 50 % and 7 %. Reviewers are Sonnet: Haiku flagged 0 of 10 known-bad.)
   `npm run corpus -- solve-prep --private <dir outside the repo> --tag solve1`
   shuffles all `mech-ok` candidates of all patterns and forms together and writes batches of 90
   (`work/solve1/batchNN.in.json`: opaque id, blanked sentence, infinitive). The id map goes to
   the private directory. One fresh subagent per batch: read `briefs/solver.md`, input file X,
   output `batchNN.out.json`, open nothing else. Then
   `npm run corpus -- solve-merge --private <dir> --tag solve1`: a candidate is kept (`solve-ok`)
   only if the solver's best form is the target, it names no other form as equally acceptable,
   and its conjugated answer is one the conjugator gives.
5. **Language review.** `npm run corpus -- review-prep --tag review1` writes batches of 80
   `solve-ok` candidates per pattern and form, with answer, cue and lemmas. One fresh subagent per
   batch with `briefs/reviewer.md`. `npm run corpus -- review-merge --tag review1`:
   `ok` → accepted (a corrected cue is taken over if it passes the checks); `reject` →
   `rej-review`; `fix` → `rej-review`, and the corrected sentence enters as a new candidate
   (`<id>.fix`) that goes through steps 3 to 5 again.
6. **Top up.** `npm run corpus -- status` shows what each item has. `plan --round 2` (then 3…)
   writes slots only for what is missing, with persons and verbs chosen to fill the gaps; repeat
   steps 2 to 5 with new tags until every item has 6 `ok` sentences of the persons it still lacks, or it is clear it will not.
   After round 4 an item that is still short ships short: `npm run corpus -- rebalance` re-picks it
   so that persons and verbs are balanced for the length it ships, and the pull request lists it.
   Always pass `--pattern`: without it `rebalance` re-picks the items of patterns that already shipped.
   A pattern with a form that has fewer than 3 sentences cannot ship (the data test needs all seven
   forms): move its file from `accepted/` to `held/` and say so in the pull request (`falloir`, batch B).
7. **Accept and build.** `npm run corpus -- accept` chooses 6 per item: one of each person (« il »
   only for falloir), no verb more than its even share (a pattern of 20 verbs shows each verb at
   most once per item), no more than 2 sentences with the same three first words or the same cue
   trigger, preferring verbs not yet met in the pattern's other forms, lemmas used least in the
   rest of the corpus and sentences the solver did not hesitate about. It puts them in their final
   order (verb, person, lemmas and openings interleaved) and writes `accepted/<model>.json`; spare
   `ok` sentences stay in the state. If the limits leave no candidate it stops short of 6 and says
   so: plan another round for the persons it lacks. Then `npm run corpus -- build` (writes
   `js/data/corpus/` and `proofreading/`), `npm run validate`, `npm test`, `npm run sw`.
   (`npm run corpus -- crop` cuts accepted items down to 6; it was run once for the first 8 patterns.)
8. **Report** `npm run corpus -- stats`: written, rejected at each stage and why, accepted.

## After proofreading

`accepted/<model>.json` is the source of what ships. To correct a sentence, edit it there (text,
cue, metadata), then `build`, `validate`, `test`, `sw`. To remove one, **replace it in place** with
a spare from `state/` (status `ok`, not in the accepted file) rather than deleting it: the
learner's cursor counts positions in the item, so the order of the others must not change.
Sentences added later by `accept` are appended after the existing ones.

## What the checks cover

Mechanical (certain): one blank; the writer's form is the conjugator's for that verb, form and
subject; elision before the blank for every accepted answer; the subject named in the metadata
stands before the blank and agrees with the person; number and gender plausible; 2–3 lemmas from
the offered menu, present in the sentence; 6–18 words; cue format and its trigger quoted from the
sentence; duplicates and near-duplicates inside a pattern; no lemma combination twice in the
whole corpus; persons and verbs balanced per item; variety of openings and triggers.

Special cases:

- **Auxiliary** (`passer` only: `AUX_VERBS` in `lib.mjs`). The slot of a compound form carries `aux`
  (`avoir` / `être`, alternating); the sentence's meaning must force it (« a passé trois heures » /
  « est passé par Lyon »). It is stored as `aux` in the state and `accepted/`, shipped as `x`, and
  passed to the conjugator everywhere an answer is computed. The blind solver is not told: it
  must find the auxiliary from the meaning, and its answer is compared with the stored one.
- **Missing persons** (`falloir`: « il » only). Slots, the person balance and the validator use the
  persons the pattern's verbs have, no more.
- **Reflexive verbs.** The pronoun is inside the blank and the answer (« me lève », « s'est
  arrêtée », « nous levons »); nothing else but « ne » may stand between the subject and the blank,
  and a clitic directly before it is refused.
- **Être as auxiliary.** The participle agrees: the writer shows the subject's gender and number
  where it is natural (a name, « elle », « les enfants »), else both agreeing forms are accepted.

Judgement (subagents): that the form is forced (blind solve), and grammar, naturalness, level and
the truth of the cue (review). Both can err; the owner's proofreading is the last check.
