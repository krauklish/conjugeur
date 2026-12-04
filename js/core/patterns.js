// Conjugation patterns: which verbs conjugate alike. The review unit is
// pattern × form, so verbs of one pattern share one spaced-repetition item and
// supply its sentence variety. Pure: verbs and the list of model verbs come in.
//
// A verb's pattern is not stored on the verb (the lesson verbs are generated
// and must not be edited): it is derived from its tables. Two verbs share a
// pattern exactly when their signatures are equal, and a pattern is named after
// its model verb, listed in js/data/patterns.js.

// Pattern ids start with this character, which no infinitive does, so a
// statistics key always tells whether it names a pattern (« ~parler|ind.pc »)
// or, as before patterns existed, a verb (« parler|ind.pc »).
export const PATTERN_PREFIX = '~';
export const patternId = (model) => `${PATTERN_PREFIX}${model}`;
export const isPatternId = (s) => typeof s === 'string' && s.startsWith(PATTERN_PREFIX);

// « se lever » → « lever », « s'occuper » → « occuper »: the tables are the plain verb's.
export const bareInfinitive = (inf) => inf.replace(/^se |^s'/, '');

function commonPrefix(words) {
  let p = words[0] ?? '';
  for (const w of words) {
    let i = 0;
    while (i < p.length && p[i] === w[i]) i++;
    p = p.slice(0, i);
  }
  return p;
}

// The part every form of the verb starts with: « parl », « corrig », « commen »
// (c / ç alternate), « l » for lever (lève, levons), « » for aller.
export function stemOf(verb, simpleFormIds) {
  const forms = simpleFormIds.flatMap((id) => verb.simple?.[id] ?? []).filter((f) => f != null);
  return commonPrefix([bareInfinitive(verb.inf), verb.pp, ...forms]);
}

// Everything the learner has to get right apart from the stem: the ending of
// every stored form, of the participle and of the infinitive, the auxiliary
// (être brings agreement), whether the verb is reflexive (the pronoun is part
// of the answer), whether its participle stays invariable, missing persons.
// `alone` marks a verb that must not share (its name becomes part of the signature).
export function signature(verb, simpleFormIds, alone = false) {
  const cut = (w) => (w == null ? null : w.slice(stemOf(verb, simpleFormIds).length));
  return JSON.stringify([
    cut(bareInfinitive(verb.inf)), verb.aux, !!verb.pronominal, !!verb.ppInvariable, !!verb.impersonal,
    cut(verb.pp), simpleFormIds.map((id) => (verb.simple?.[id] ?? []).map(cut)),
    alone ? verb.inf : null,
  ]);
}

/**
 * verbs: the verb list; models: infinitives, one per pattern, in display
 * order; alone: infinitives that never share a pattern.
 * Returns
 *   ids            pattern ids, in model order (then any undeclared ones)
 *   of(inf)        pattern id of a verb, null for an unknown verb
 *   model(id)      the pattern's model verb
 *   verbsOf(id)    its verbs, in verb-list order
 *   problems       what the validator reports (empty when the data is sound)
 * A verb whose signature matches no model still works, as a pattern of its
 * own named after itself, and is listed in `problems`: the app must not break
 * on a freshly imported lesson verb, but the data check must fail.
 */
export function createPatterns({ verbs, models, alone = [], simpleFormIds }) {
  const problems = [];
  const byInf = new Map(verbs.map((v) => [v.inf, v]));
  const aloneSet = new Set(alone);
  const sig = (v) => signature(v, simpleFormIds, aloneSet.has(v.inf));

  for (const v of verbs) {
    if (isPatternId(v.inf) || v.inf.includes('|')) problems.push(`${v.inf}: an infinitive must not start with "${PATTERN_PREFIX}" or contain "|"`);
  }
  for (const inf of aloneSet) if (!byInf.has(inf)) problems.push(`alone: unknown verb ${inf}`);

  const bySignature = new Map(); // signature -> pattern id
  const modelOf = new Map(); // pattern id -> model infinitive
  for (const m of models) {
    const v = byInf.get(m);
    if (!v) { problems.push(`model ${m}: unknown verb`); continue; }
    if (modelOf.has(patternId(m))) { problems.push(`model ${m}: listed twice`); continue; }
    const s = sig(v);
    if (bySignature.has(s)) {
      problems.push(`model ${m}: conjugates like ${modelOf.get(bySignature.get(s))}, which is already a model`);
      continue;
    }
    bySignature.set(s, patternId(m));
    modelOf.set(patternId(m), m);
  }

  const patternOfVerb = new Map();
  const members = new Map([...modelOf.keys()].map((id) => [id, []]));
  for (const v of verbs) {
    let id = bySignature.get(sig(v));
    if (!id) {
      problems.push(`${v.inf}: no pattern (add it, or the verb it conjugates like, to the models in js/data/patterns.js)`);
      id = patternId(v.inf);
      bySignature.set(sig(v), id);
      modelOf.set(id, v.inf);
      members.set(id, []);
    }
    patternOfVerb.set(v.inf, id);
    members.get(id).push(v.inf);
  }

  return {
    ids: [...modelOf.keys()],
    of: (inf) => patternOfVerb.get(inf) ?? null,
    model: (id) => modelOf.get(id) ?? null,
    verbsOf: (id) => members.get(id) ?? [],
    problems,
  };
}
