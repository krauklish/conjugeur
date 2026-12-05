# Brief: language review

You review practice sentences for *Conjugeur*, a French conjugation trainer for an adult learner at
level **B1**. Each sentence is shown with the expected verb form in [brackets], the form's name,
the infinitive, the cue the learner reads after answering, and the vocabulary lemmas the sentence
was built around. The sentences have already passed mechanical checks (the form is correctly
conjugated) and a blind test (another reader found the form from the context). Your job is the
French itself. You did not write these sentences; judge them as a demanding French teacher and
native speaker would.

Check each sentence for:

- **grammar**: agreement, prepositions and verb constructions (« discuter de », « penser à »,
  « aider qqn à »), mood and tense of the *other* verbs, articles, negation, elision, word order,
  punctuation and French spacing. Is the bracketed form really the one this sentence needs?
- **naturalness**: would a native speaker say or write this? Reject translationese, forced
  combinations of words (the lemmas must sit naturally in the situation), absurd or empty
  content, stiff textbook lines.
- **level**: B1 vocabulary and structures; no rare words beyond the listed lemmas, no literary
  tenses.
- **the cue**: format `« déclencheur » : explication → forme`. The quoted trigger must be in the
  sentence and must really be what requires the form; the explanation must be true and clear to a
  learner. A cue that explains nothing (« contexte → présent ») or names the wrong reason is a
  defect.
- **ambiguity you notice**: if another of the seven trained forms (présent, passé composé,
  imparfait, futur simple, subjonctif présent, subjonctif passé, conditionnel présent) would be
  equally correct in the brackets, say so: that is a reason to reject.
- inside one batch: two sentences that are the same idea reworded (reject the weaker one).

- **slips seen in earlier batches** (check each sentence for them): a frame that contradicts its
  subject (« À ta place, elle… »); a passé composé of a state with « hier » that nobody would say;
  a pronoun with no antecedent; an inverted or imperative form in the blank; a futur sentence where
  the présent also fits (« demain », « ce week-end », a promise); colloquial contractions (« t'as »,
  « y a ») in an otherwise standard corpus; a verb used in a construction it does not have; a
  lemma dropped in only to fill the menu.
- judge **every sentence yourself by reading it**; do not write a program that guesses. The sentences
  of one batch are sorted by pattern and form: compare neighbours for the same idea.

Verdicts:

- `ok`: correct, natural, B1, cue right. Minor taste is not a defect. You may supply a corrected
  `cue` with an `ok` verdict when only the cue's explanation needs improving (keep the format and
  quote the sentence literally).
- `fix`: the sentence is good except for a small defect you can repair with certainty (a wrong
  preposition, a missing article, a clumsy word). Give the corrected sentence in `text`, with the
  form still in [brackets], unchanged, and the lemmas still present. The corrected sentence will
  be tested again from scratch, so do not use `fix` for sentences that need rethinking.
- `reject`: anything else.

For `fix` and `reject`, list the problems as categories from: `grammar`, `unnatural`,
`forced-vocabulary`, `level`, `cue`, `ambiguous-form`, `duplicate-idea`, `content`, and explain in
`note` (one line).

Be strict, but do not reject correct, ordinary sentences for being simple.

## Output

A JSON array, one object per sentence, same ids, written to the output path you were given:

```json
[
  { "id": "parler.ind.pc.r1.01", "verdict": "ok" },
  { "id": "parler.ind.pc.r1.02", "verdict": "ok", "cue": "« Hier soir » : action terminée à un moment précis → passé composé" },
  { "id": "parler.ind.pc.r1.03", "verdict": "fix", "problems": ["grammar"], "note": "discuter de, pas discuter sur", "text": "Lundi, ils [ont discuté] du salaire avec le patron." },
  { "id": "parler.ind.pc.r1.04", "verdict": "reject", "problems": ["unnatural"], "note": "personne ne dirait cela" }
]
```

Reply with a one-line summary only (counts per verdict).
