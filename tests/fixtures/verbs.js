export const VERBS = [
  { inf: 'être', aux: 'avoir', pp: 'été', simple: {
    'ind.present': ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'],
    'ind.imparfait': ['étais', 'étais', 'était', 'étions', 'étiez', 'étaient'],
    'ind.futur': ['serai', 'seras', 'sera', 'serons', 'serez', 'seront'],
    'cond.present': ['serais', 'serais', 'serait', 'serions', 'seriez', 'seraient'],
    'subj.present': ['sois', 'sois', 'soit', 'soyons', 'soyez', 'soient'],
  } },
  { inf: 'avoir', aux: 'avoir', pp: 'eu', simple: {
    'ind.present': ['ai', 'as', 'a', 'avons', 'avez', 'ont'],
    'ind.imparfait': ['avais', 'avais', 'avait', 'avions', 'aviez', 'avaient'],
    'ind.futur': ['aurai', 'auras', 'aura', 'aurons', 'aurez', 'auront'],
    'cond.present': ['aurais', 'aurais', 'aurait', 'aurions', 'auriez', 'auraient'],
    'subj.present': ['aie', 'aies', 'ait', 'ayons', 'ayez', 'aient'],
  } },
  { inf: 'aller', aux: 'être', pp: 'allé', simple: {
    'ind.present': ['vais', 'vas', 'va', 'allons', 'allez', 'vont'],
    'ind.imparfait': ['allais', 'allais', 'allait', 'allions', 'alliez', 'allaient'],
    'ind.futur': ['irai', 'iras', 'ira', 'irons', 'irez', 'iront'],
    'cond.present': ['irais', 'irais', 'irait', 'irions', 'iriez', 'iraient'],
    'subj.present': ['aille', 'ailles', 'aille', 'allions', 'alliez', 'aillent'],
  } },
  { inf: 'faire', aux: 'avoir', pp: 'fait', simple: {
    'ind.present': ['fais', 'fais', 'fait', 'faisons', 'faites', 'font'],
    'ind.imparfait': ['faisais', 'faisais', 'faisait', 'faisions', 'faisiez', 'faisaient'],
    'ind.futur': ['ferai', 'feras', 'fera', 'ferons', 'ferez', 'feront'],
    'cond.present': ['ferais', 'ferais', 'ferait', 'ferions', 'feriez', 'feraient'],
    'subj.present': ['fasse', 'fasses', 'fasse', 'fassions', 'fassiez', 'fassent'],
  } },
  { inf: 'passer', aux: 'avoir', pp: 'passé', simple: {
    'ind.present': ['passe', 'passes', 'passe', 'passons', 'passez', 'passent'],
    'ind.imparfait': ['passais', 'passais', 'passait', 'passions', 'passiez', 'passaient'],
    'ind.futur': ['passerai', 'passeras', 'passera', 'passerons', 'passerez', 'passeront'],
    'cond.present': ['passerais', 'passerais', 'passerait', 'passerions', 'passeriez', 'passeraient'],
    'subj.present': ['passe', 'passes', 'passe', 'passions', 'passiez', 'passent'],
  } },
  { inf: 'falloir', aux: 'avoir', pp: 'fallu', impersonal: true, simple: {
    'ind.present': [null, null, 'faut', null, null, null],
    'ind.imparfait': [null, null, 'fallait', null, null, null],
    'ind.futur': [null, null, 'faudra', null, null, null],
    'cond.present': [null, null, 'faudrait', null, null, null],
    'subj.present': [null, null, 'faille', null, null, null],
  } },
  // 2e groupe (-iss-), and a reflexive -ir verb with être: tables are the plain verb's.
  { inf: 'finir', aux: 'avoir', pp: 'fini', simple: {
    'ind.present': ['finis', 'finis', 'finit', 'finissons', 'finissez', 'finissent'],
    'ind.imparfait': ['finissais', 'finissais', 'finissait', 'finissions', 'finissiez', 'finissaient'],
    'ind.futur': ['finirai', 'finiras', 'finira', 'finirons', 'finirez', 'finiront'],
    'cond.present': ['finirais', 'finirais', 'finirait', 'finirions', 'finiriez', 'finiraient'],
    'subj.present': ['finisse', 'finisses', 'finisse', 'finissions', 'finissiez', 'finissent'],
  } },
  { inf: 'se sentir', aux: 'être', pp: 'senti', pronominal: true, simple: {
    'ind.present': ['sens', 'sens', 'sent', 'sentons', 'sentez', 'sentent'],
    'ind.imparfait': ['sentais', 'sentais', 'sentait', 'sentions', 'sentiez', 'sentaient'],
    'ind.futur': ['sentirai', 'sentiras', 'sentira', 'sentirons', 'sentirez', 'sentiront'],
    'cond.present': ['sentirais', 'sentirais', 'sentirait', 'sentirions', 'sentiriez', 'sentiraient'],
    'subj.present': ['sente', 'sentes', 'sente', 'sentions', 'sentiez', 'sentent'],
  } },
];
