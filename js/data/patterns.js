// Conjugation patterns, each named by its model verb. A verb belongs to the
// pattern whose model it conjugates like in every trained form, apart from the
// stem (see js/core/patterns.js: same endings, auxiliary, reflexive or not).
// The order is the order of the progress view.
//
// Every verb must match a model: `npm run validate` fails otherwise. After an
// import of new lesson verbs, add a line here for each new way of conjugating
// (most irregular verbs are a pattern of one). Never rename or remove a model
// that has been released: saved statistics are keyed by it (« ~parler|ind.pc »).

export const PATTERN_MODELS = [
  // Irregular, each on its own
  'être', 'avoir', 'aller', 'faire', 'dire', 'pouvoir', 'vouloir', 'savoir', 'devoir', 'falloir',
  'voir', 'venir', 'prendre', 'mettre', 'croire',

  // Regular -er: avoir; être (agreement); reflexive (pronoun, être, agreement)
  'parler',
  'entrer',
  's\'arrêter',
  // -er with a spelling change: each subtype is its own pattern
  'corriger',     // -ger: nous corrigeons, je corrigeais
  'commencer',    // -cer: nous commençons, je commençais
  'jeter',        // doubled consonant: je jette
  'congeler',     // e → è: je congèle
  'protéger',     // é → è, and -ger: je protège, nous protégeons
  'essayer',      // -yer: j'essaie
  'se lever',     // e → è, reflexive
  'se rappeler',  // doubled consonant, reflexive, invariable participle
  // Auxiliary avoir or être depending on the meaning (see PATTERN_ALONE)
  'passer',

  // -ir
  'finir',        // -iss-
  'partir',       // être
  'sentir',       // like partir, but avoir
  'se sentir',    // reflexive
  'cueillir',
  'soutenir',     // like venir, but avoir

  // -re, -oir
  'reconstruire', // also prédire: -uire and -dire verbs with « vous …sez » conjugate alike
  'convaincre',
  'éteindre',
  'prévoir',      // not like voir: je prévoirai
];

// Verbs that never share a pattern although their tables match another model.
// passer: tables of a regular -er verb, but the learner must also choose the
// auxiliary from the meaning (« a passé un examen », « est passé par Paris »).
export const PATTERN_ALONE = ['passer'];
