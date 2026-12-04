# Brief: blind solve

You test practice sentences for a French conjugation trainer (learner level B1). Each sentence has
one blank `___` and comes with the infinitive of the verb that goes in it. You do **not** know which
form the author intended, and finding that out by any means other than reading the sentence would
make this test worthless: **open only the input file you were given, no other file in the
repository**, and do not search for the sentences elsewhere.

The trainer practises exactly seven forms:

| id | form |
|---|---|
| `ind.present` | indicatif présent |
| `ind.pc` | passé composé |
| `ind.imparfait` | imparfait |
| `ind.futur` | futur simple |
| `subj.present` | subjonctif présent |
| `subj.passe` | subjonctif passé |
| `cond.present` | conditionnel présent |

The blank holds the conjugated verb only, in one piece (for compound forms: auxiliary + participle),
agreeing with the subject in the sentence.

For each sentence:

1. Read it as an educated native speaker would. Decide which of the seven forms is the **best**
   fit, and write the conjugated form (`answer`) for the sentence's subject.
2. Then try each of the other six in the blank. List in `also` every form that is **equally
   acceptable**: a careful native speaker could just as well say it in this context, in standard
   French, without the sentence becoming odd or changing register. Do not list forms that are
   merely possible in some far-fetched reading, that are clearly less natural, or that are
   grammatical but contradict a time marker or the logic of the sentence. But do list a form when
   you honestly hesitate between it and your best answer: an ambiguous exercise is exactly what
   this test must catch.
3. Judge the grammar, not the spelling coincidence: for regular -er verbs « parle » is both
   indicatif and subjonctif présent. Say which mood the sentence requires; list the other in
   `also` only if the *context* allows both moods.
4. If the sentence is broken (the blank cannot be filled by one contiguous form of this verb, the
   subject is unclear, the French is wrong), still give your best answer and say what is wrong in
   `note`.

Be honest in both directions: do not hunt for alternatives that no one would say, and do not
suppress a real one. Typical real ambiguities: présent / futur with « demain »; passé composé /
imparfait for a state with a bare past time; subjonctif présent / passé when nothing dates the
action; présent / imparfait when nothing dates the sentence; futur / conditionnel after a
reporting verb.

## Output

A JSON array, one object per sentence, same ids, written to the output path you were given:

```json
[
  { "id": "q0001", "best": "ind.pc", "answer": "avons parlé", "also": [], "note": "" },
  { "id": "q0002", "best": "ind.futur", "answer": "serai", "also": ["ind.present"], "note": "« demain » : le présent passe aussi" }
]
```

`note` is optional, in French or English, one short line. Reply with a one-line summary only.
