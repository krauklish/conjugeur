import { FORMS, formById } from '../data/forms.js';
import { agreeParticiple, startsWithVowelSound } from './french.js';

const SIMPLE_IDS = FORMS.filter((f) => f.kind === 'simple').map((f) => f.id);

// Reflexive pronoun by person; m', t', s' before a vowel sound (« m'intéresse », « s'est arrêté »).
const REFLEXIVE = ['me', 'te', 'se', 'nous', 'vous', 'se'];
function withReflexive(answer, person) {
  const p = REFLEXIVE[person];
  return p.length === 2 && startsWithVowelSound(answer) ? `${p[0]}'${answer}` : `${p} ${answer}`;
}

// Number when the subject doesn't say: vous may be polite singular or plural.
function numbersFor(person, number) {
  if (number === 's' || number === 'p') return [number];
  const dflt = person === 3 || person === 5 ? 'p' : 's';
  if (number === undefined && person !== 4) return [dflt];
  return dflt === 's' ? ['s', 'p'] : ['p', 's'];
}

export function createConjugator(verbs) {
  const byInf = new Map(verbs.map((v) => [v.inf, v]));

  function getVerb(inf) {
    return byInf.get(inf) ?? null;
  }

  function requireVerb(inf) {
    const v = getVerb(inf);
    if (!v) throw new Error(`Unknown verb: ${inf}`);
    return v;
  }

  // A person is missing (defective verb) when no simple tense has a form for it.
  function personExists(verb, person) {
    return SIMPLE_IDS.some((id) => verb.simple[id]?.[person] != null);
  }

  // Reflexive verbs (verb.pronominal) carry their pronoun in the answer: « me lève », « s'est arrêtée ».
  // verb.ppInvariable: the reflexive pronoun is an indirect object, so the participle never agrees (« elle s'est rappelé son adresse »).
  function conjugate(inf, formId, subject, opts = {}) {
    const answers = conjugateBare(inf, formId, subject, opts);
    const verb = requireVerb(inf);
    return answers && verb.pronominal ? answers.map((a) => withReflexive(a, subject.person)) : answers;
  }

  function conjugateBare(inf, formId, subject, opts = {}) {
    const verb = requireVerb(inf);
    const form = formById(formId);
    if (!form) throw new Error(`Unknown form id: ${formId}`);
    const person = subject?.person;
    if (!Number.isInteger(person) || person < 0 || person > 5) {
      throw new Error(`Bad person: ${person} (expected 0..5)`);
    }

    if (form.kind === 'simple') {
      const table = verb.simple[formId];
      if (!table) throw new Error(`Verb ${inf} has no table for ${formId}`);
      return table[person] == null ? null : [table[person]];
    }

    if (!personExists(verb, person)) return null;
    const auxInf = opts.aux ?? verb.aux;
    if (auxInf !== 'être' && auxInf !== 'avoir') throw new Error(`Bad auxiliary: ${auxInf}`);
    const auxForms = conjugateBare(auxInf, form.auxForm, { person });
    if (!auxForms) return null;
    const aux = auxForms[0];

    if (auxInf === 'avoir' || verb.ppInvariable) return [`${aux} ${verb.pp}`]; // no preceding direct objects in v1
    const genders = subject.gender ? [subject.gender] : ['m', 'f'];
    const out = new Set();
    for (const n of numbersFor(person, subject.number)) {
      for (const g of genders) out.add(`${aux} ${agreeParticiple(verb.pp, g, n)}`);
    }
    return [...out];
  }

  function allForms(inf) {
    requireVerb(inf);
    const result = [];
    for (const { id } of FORMS) {
      for (let person = 0; person < 6; person++) {
        const answers = conjugate(inf, id, { person });
        if (answers) result.push({ formId: id, person, answers });
      }
    }
    return result;
  }

  return { conjugate, allForms, getVerb };
}
