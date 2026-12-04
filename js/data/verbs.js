// Conjugation data for the core verbs: the 20 most frequent French verbs, then four added by the owner
// (s'occuper, finir, partir, se sentir).
// Person index: 0 je, 1 tu, 2 il/elle/on, 3 nous, 4 vous, 5 ils/elles.
// group: 1 = regular -er verb, 2 = regular -ir verb with -iss- (finir), 3 = irregular (shown as « irrégulier »).
// pronominal: true = reflexive verb, keyed by its reflexive infinitive; the tables are the plain verb's.
// Only simple tenses are stored; compound tenses derive from `aux` + `pp`.
// Validate with `npm run validate` (add `-- --list` to proofread).

import { LESSON_VERBS } from './lesson-verbs.js';

const CORE_VERBS = [
  {
    inf: 'être', group: 3, aux: 'avoir', pp: 'été',
    simple: {
      'ind.present':   ['suis',    'es',      'est',     'sommes',   'êtes',    'sont'],
      'ind.imparfait': ['étais',   'étais',   'était',   'étions',   'étiez',   'étaient'],
      'ind.futur':     ['serai',   'seras',   'sera',    'serons',   'serez',   'seront'],
      'cond.present': ['serais', 'serais', 'serait', 'serions', 'seriez', 'seraient'],
      'subj.present':  ['sois',    'sois',    'soit',    'soyons',   'soyez',   'soient'],
    },
  },
  {
    inf: 'avoir', group: 3, aux: 'avoir', pp: 'eu',
    simple: {
      'ind.present':   ['ai',      'as',      'a',       'avons',    'avez',    'ont'],
      'ind.imparfait': ['avais',   'avais',   'avait',   'avions',   'aviez',   'avaient'],
      'ind.futur':     ['aurai',   'auras',   'aura',    'aurons',   'aurez',   'auront'],
      'cond.present': ['aurais', 'aurais', 'aurait', 'aurions', 'auriez', 'auraient'],
      'subj.present':  ['aie',     'aies',    'ait',     'ayons',    'ayez',    'aient'],
    },
  },
  {
    inf: 'faire', group: 3, aux: 'avoir', pp: 'fait',
    simple: {
      'ind.present':   ['fais',    'fais',    'fait',    'faisons',  'faites',  'font'],
      'ind.imparfait': ['faisais', 'faisais', 'faisait', 'faisions', 'faisiez', 'faisaient'],
      'ind.futur':     ['ferai',   'feras',   'fera',    'ferons',   'ferez',   'feront'],
      'cond.present': ['ferais', 'ferais', 'ferait', 'ferions', 'feriez', 'feraient'],
      'subj.present':  ['fasse',   'fasses',  'fasse',   'fassions', 'fassiez', 'fassent'],
    },
  },
  {
    inf: 'dire', group: 3, aux: 'avoir', pp: 'dit',
    simple: {
      'ind.present':   ['dis',     'dis',     'dit',     'disons',   'dites',   'disent'],
      'ind.imparfait': ['disais',  'disais',  'disait',  'disions',  'disiez',  'disaient'],
      'ind.futur':     ['dirai',   'diras',   'dira',    'dirons',   'direz',   'diront'],
      'cond.present': ['dirais', 'dirais', 'dirait', 'dirions', 'diriez', 'diraient'],
      'subj.present':  ['dise',    'dises',   'dise',    'disions',  'disiez',  'disent'],
    },
  },
  {
    inf: 'pouvoir', group: 3, aux: 'avoir', pp: 'pu',
    simple: {
      'ind.present':   ['peux',    'peux',    'peut',    'pouvons',  'pouvez',  'peuvent'],
      'ind.imparfait': ['pouvais', 'pouvais', 'pouvait', 'pouvions', 'pouviez', 'pouvaient'],
      'ind.futur':     ['pourrai', 'pourras', 'pourra',  'pourrons', 'pourrez', 'pourront'],
      'cond.present': ['pourrais', 'pourrais', 'pourrait', 'pourrions', 'pourriez', 'pourraient'],
      'subj.present':  ['puisse',  'puisses', 'puisse',  'puissions','puissiez','puissent'],
    },
  },
  {
    inf: 'aller', group: 3, aux: 'être', pp: 'allé',
    simple: {
      'ind.present':   ['vais',    'vas',     'va',      'allons',   'allez',   'vont'],
      'ind.imparfait': ['allais',  'allais',  'allait',  'allions',  'alliez',  'allaient'],
      'ind.futur':     ['irai',    'iras',    'ira',     'irons',    'irez',    'iront'],
      'cond.present': ['irais', 'irais', 'irait', 'irions', 'iriez', 'iraient'],
      'subj.present':  ['aille',   'ailles',  'aille',   'allions',  'alliez',  'aillent'],
    },
  },
  {
    inf: 'voir', group: 3, aux: 'avoir', pp: 'vu',
    simple: {
      'ind.present':   ['vois',    'vois',    'voit',    'voyons',   'voyez',   'voient'],
      'ind.imparfait': ['voyais',  'voyais',  'voyait',  'voyions',  'voyiez',  'voyaient'],
      'ind.futur':     ['verrai',  'verras',  'verra',   'verrons',  'verrez',  'verront'],
      'cond.present': ['verrais', 'verrais', 'verrait', 'verrions', 'verriez', 'verraient'],
      'subj.present':  ['voie',    'voies',   'voie',    'voyions',  'voyiez',  'voient'],
    },
  },
  {
    inf: 'savoir', group: 3, aux: 'avoir', pp: 'su',
    simple: {
      'ind.present':   ['sais',    'sais',    'sait',    'savons',   'savez',   'savent'],
      'ind.imparfait': ['savais',  'savais',  'savait',  'savions',  'saviez',  'savaient'],
      'ind.futur':     ['saurai',  'sauras',  'saura',   'saurons',  'saurez',  'sauront'],
      'cond.present': ['saurais', 'saurais', 'saurait', 'saurions', 'sauriez', 'sauraient'],
      'subj.present':  ['sache',   'saches',  'sache',   'sachions', 'sachiez', 'sachent'],
    },
  },
  {
    inf: 'vouloir', group: 3, aux: 'avoir', pp: 'voulu',
    simple: {
      'ind.present':   ['veux',    'veux',    'veut',    'voulons',  'voulez',  'veulent'],
      'ind.imparfait': ['voulais', 'voulais', 'voulait', 'voulions', 'vouliez', 'voulaient'],
      'ind.futur':     ['voudrai', 'voudras', 'voudra',  'voudrons', 'voudrez', 'voudront'],
      'cond.present': ['voudrais', 'voudrais', 'voudrait', 'voudrions', 'voudriez', 'voudraient'],
      'subj.present':  ['veuille', 'veuilles','veuille', 'voulions', 'vouliez', 'veuillent'],
    },
  },
  {
    inf: 'venir', group: 3, aux: 'être', pp: 'venu',
    simple: {
      'ind.present':   ['viens',   'viens',   'vient',   'venons',   'venez',   'viennent'],
      'ind.imparfait': ['venais',  'venais',  'venait',  'venions',  'veniez',  'venaient'],
      'ind.futur':     ['viendrai','viendras','viendra', 'viendrons','viendrez','viendront'],
      'cond.present': ['viendrais', 'viendrais', 'viendrait', 'viendrions', 'viendriez', 'viendraient'],
      'subj.present':  ['vienne',  'viennes', 'vienne',  'venions',  'veniez',  'viennent'],
    },
  },
  {
    inf: 'devoir', group: 3, aux: 'avoir', pp: 'dû',
    simple: {
      'ind.present':   ['dois',    'dois',    'doit',    'devons',   'devez',   'doivent'],
      'ind.imparfait': ['devais',  'devais',  'devait',  'devions',  'deviez',  'devaient'],
      'ind.futur':     ['devrai',  'devras',  'devra',   'devrons',  'devrez',  'devront'],
      'cond.present': ['devrais', 'devrais', 'devrait', 'devrions', 'devriez', 'devraient'],
      'subj.present':  ['doive',   'doives',  'doive',   'devions',  'deviez',  'doivent'],
    },
  },
  {
    inf: 'prendre', group: 3, aux: 'avoir', pp: 'pris',
    simple: {
      'ind.present':   ['prends',  'prends',  'prend',   'prenons',  'prenez',  'prennent'],
      'ind.imparfait': ['prenais', 'prenais', 'prenait', 'prenions', 'preniez', 'prenaient'],
      'ind.futur':     ['prendrai','prendras','prendra', 'prendrons','prendrez','prendront'],
      'cond.present': ['prendrais', 'prendrais', 'prendrait', 'prendrions', 'prendriez', 'prendraient'],
      'subj.present':  ['prenne',  'prennes', 'prenne',  'prenions', 'preniez', 'prennent'],
    },
  },
  {
    inf: 'trouver', group: 1, aux: 'avoir', pp: 'trouvé',
    simple: {
      'ind.present':   ['trouve',  'trouves', 'trouve',  'trouvons', 'trouvez', 'trouvent'],
      'ind.imparfait': ['trouvais','trouvais','trouvait','trouvions','trouviez','trouvaient'],
      'ind.futur':     ['trouverai','trouveras','trouvera','trouverons','trouverez','trouveront'],
      'cond.present': ['trouverais', 'trouverais', 'trouverait', 'trouverions', 'trouveriez', 'trouveraient'],
      'subj.present':  ['trouve',  'trouves', 'trouve',  'trouvions','trouviez','trouvent'],
    },
  },
  {
    inf: 'donner', group: 1, aux: 'avoir', pp: 'donné',
    simple: {
      'ind.present':   ['donne',   'donnes',  'donne',   'donnons',  'donnez',  'donnent'],
      'ind.imparfait': ['donnais', 'donnais', 'donnait', 'donnions', 'donniez', 'donnaient'],
      'ind.futur':     ['donnerai','donneras','donnera', 'donnerons','donnerez','donneront'],
      'cond.present': ['donnerais', 'donnerais', 'donnerait', 'donnerions', 'donneriez', 'donneraient'],
      'subj.present':  ['donne',   'donnes',  'donne',   'donnions', 'donniez', 'donnent'],
    },
  },
  {
    inf: 'falloir', group: 3, aux: 'avoir', pp: 'fallu', impersonal: true,
    simple: {
      'ind.present':   [null, null, 'faut',    null, null, null],
      'ind.imparfait': [null, null, 'fallait', null, null, null],
      'ind.futur':     [null, null, 'faudra',  null, null, null],
      'cond.present': [null, null, 'faudrait', null, null, null],
      'subj.present':  [null, null, 'faille',  null, null, null],
    },
  },
  {
    inf: 'parler', group: 1, aux: 'avoir', pp: 'parlé',
    simple: {
      'ind.present':   ['parle',   'parles',  'parle',   'parlons',  'parlez',  'parlent'],
      'ind.imparfait': ['parlais', 'parlais', 'parlait', 'parlions', 'parliez', 'parlaient'],
      'ind.futur':     ['parlerai','parleras','parlera', 'parlerons','parlerez','parleront'],
      'cond.present': ['parlerais', 'parlerais', 'parlerait', 'parlerions', 'parleriez', 'parleraient'],
      'subj.present':  ['parle',   'parles',  'parle',   'parlions', 'parliez', 'parlent'],
    },
  },
  {
    inf: 'mettre', group: 3, aux: 'avoir', pp: 'mis',
    simple: {
      'ind.present':   ['mets',    'mets',    'met',     'mettons',  'mettez',  'mettent'],
      'ind.imparfait': ['mettais', 'mettais', 'mettait', 'mettions', 'mettiez', 'mettaient'],
      'ind.futur':     ['mettrai', 'mettras', 'mettra',  'mettrons', 'mettrez', 'mettront'],
      'cond.present': ['mettrais', 'mettrais', 'mettrait', 'mettrions', 'mettriez', 'mettraient'],
      'subj.present':  ['mette',   'mettes',  'mette',   'mettions', 'mettiez', 'mettent'],
    },
  },
  {
    // Default auxiliary avoir (transitive); the app overrides to être per sentence.
    inf: 'passer', group: 1, aux: 'avoir', pp: 'passé',
    simple: {
      'ind.present':   ['passe',   'passes',  'passe',   'passons',  'passez',  'passent'],
      'ind.imparfait': ['passais', 'passais', 'passait', 'passions', 'passiez', 'passaient'],
      'ind.futur':     ['passerai','passeras','passera', 'passerons','passerez','passeront'],
      'cond.present': ['passerais', 'passerais', 'passerait', 'passerions', 'passeriez', 'passeraient'],
      'subj.present':  ['passe',   'passes',  'passe',   'passions', 'passiez', 'passent'],
    },
  },
  {
    inf: 'croire', group: 3, aux: 'avoir', pp: 'cru',
    simple: {
      'ind.present':   ['crois',   'crois',   'croit',   'croyons',  'croyez',  'croient'],
      'ind.imparfait': ['croyais', 'croyais', 'croyait', 'croyions', 'croyiez', 'croyaient'],
      'ind.futur':     ['croirai', 'croiras', 'croira',  'croirons', 'croirez', 'croiront'],
      'cond.present': ['croirais', 'croirais', 'croirait', 'croirions', 'croiriez', 'croiraient'],
      'subj.present':  ['croie',   'croies',  'croie',   'croyions', 'croyiez', 'croient'],
    },
  },
  {
    inf: 'aimer', group: 1, aux: 'avoir', pp: 'aimé',
    simple: {
      'ind.present':   ['aime',    'aimes',   'aime',    'aimons',   'aimez',   'aiment'],
      'ind.imparfait': ['aimais',  'aimais',  'aimait',  'aimions',  'aimiez',  'aimaient'],
      'ind.futur':     ['aimerai', 'aimeras', 'aimera',  'aimerons', 'aimerez', 'aimeront'],
      'cond.present': ['aimerais', 'aimerais', 'aimerait', 'aimerions', 'aimeriez', 'aimeraient'],
      'subj.present':  ['aime',    'aimes',   'aime',    'aimions',  'aimiez',  'aiment'],
    },
  },
  // Added 2026-12-04 (owner's choice): a reflexive -er verb, the -ir/-iss- type, the other common
  // -ir type with être, and its reflexive. Tables of reflexive verbs are the plain verb's (see README).
  {
    inf: 's\'occuper', group: 1, aux: 'être', pp: 'occupé', pronominal: true,
    simple: {
      'ind.present':   ['occupe',  'occupes', 'occupe',  'occupons', 'occupez', 'occupent'],
      'ind.imparfait': ['occupais', 'occupais', 'occupait', 'occupions', 'occupiez', 'occupaient'],
      'ind.futur':     ['occuperai', 'occuperas', 'occupera', 'occuperons', 'occuperez', 'occuperont'],
      'cond.present': ['occuperais', 'occuperais', 'occuperait', 'occuperions', 'occuperiez', 'occuperaient'],
      'subj.present':  ['occupe',  'occupes', 'occupe',  'occupions', 'occupiez', 'occupent'],
    },
  },
  {
    inf: 'finir', group: 2, aux: 'avoir', pp: 'fini',
    simple: {
      'ind.present':   ['finis',   'finis',   'finit',   'finissons', 'finissez', 'finissent'],
      'ind.imparfait': ['finissais', 'finissais', 'finissait', 'finissions', 'finissiez', 'finissaient'],
      'ind.futur':     ['finirai', 'finiras', 'finira',  'finirons', 'finirez', 'finiront'],
      'cond.present': ['finirais', 'finirais', 'finirait', 'finirions', 'finiriez', 'finiraient'],
      'subj.present':  ['finisse', 'finisses', 'finisse', 'finissions', 'finissiez', 'finissent'],
    },
  },
  {
    inf: 'partir', group: 3, aux: 'être', pp: 'parti',
    simple: {
      'ind.present':   ['pars',    'pars',    'part',    'partons',  'partez',  'partent'],
      'ind.imparfait': ['partais', 'partais', 'partait', 'partions', 'partiez', 'partaient'],
      'ind.futur':     ['partirai', 'partiras', 'partira', 'partirons', 'partirez', 'partiront'],
      'cond.present': ['partirais', 'partirais', 'partirait', 'partirions', 'partiriez', 'partiraient'],
      'subj.present':  ['parte',   'partes',  'parte',   'partions', 'partiez', 'partent'],
    },
  },
  {
    // The plain « sentir » is a lesson verb (avoir); the reflexive is its own entry, with être.
    inf: 'se sentir', group: 3, aux: 'être', pp: 'senti', pronominal: true,
    simple: {
      'ind.present':   ['sens',    'sens',    'sent',    'sentons',  'sentez',  'sentent'],
      'ind.imparfait': ['sentais', 'sentais', 'sentait', 'sentions', 'sentiez', 'sentaient'],
      'ind.futur':     ['sentirai', 'sentiras', 'sentira', 'sentirons', 'sentirez', 'sentiront'],
      'cond.present': ['sentirais', 'sentirais', 'sentirait', 'sentirions', 'sentiriez', 'sentiraient'],
      'subj.present':  ['sente',   'sentes',  'sente',   'sentions', 'sentiez', 'sentent'],
    },
  },
];

// Core verbs (hand-verified) followed by the verbs from the lessons (generated, see tools/import-base.mjs).
export const VERBS = [...CORE_VERBS, ...LESSON_VERBS];
