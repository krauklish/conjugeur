// All user-visible French text. Quotes are « » with non-breaking spaces ( ),
// apostrophes are typographic (’).

import { formById } from '../data/forms.js';

const NB = ' ';

export const S = {
  navLabel: 'Navigation',
  views: { practice: 'Exercice', settings: 'Réglages', progress: 'Progrès' },
  answerLabel: 'Votre réponse',
  // Zero screen: the middle part links to the settings view.
  empty: { before: `Choisissez au moins un verbe et une forme `, link: 'dans les réglages', after: '.' },
  settings: {
    forms: 'Formes',
    verbs: 'Verbes',
    all: 'Tous',
    none: 'Aucun',
    emptyHint: 'Choisissez au moins un verbe et une forme.',
  },
  progress: {
    none: 'Aucune réponse pour l’instant.',
    review: 'À revoir',
    dueNone: 'Rien à réviser pour l’instant.',
    notEnough: 'Pas encore assez de réponses.',
    table: `Réussite par modèle de conjugaison et par forme, en${NB}%`,
    verb: 'Modèle',
    unseen: '·',
    clear: 'Effacer la progression',
    confirmClear: `Effacer toute la progression${NB}?`,
  },
  sync: {
    title: 'Synchronisation',
    intro: 'Retrouvez votre progression sur un autre appareil.',
    enable: 'Activer',
    haveCode: 'Avec le code d’un autre appareil',
    codeLabel: 'Code',
    join: 'Rejoindre',
    invalid: 'Ce code n’est pas valable.',
    link: 'Lien à ouvrir sur l’autre appareil',
    copy: 'Copier',
    copied: 'Copié',
    code: 'Ou code à y saisir',
    warning: 'Toute personne qui a ce lien ou ce code peut lire et modifier la progression.',
    now: 'Synchroniser',
    disconnect: 'Déconnecter cet appareil',
    confirmDisconnect: `Déconnecter cet appareil${NB}? Sa progression est conservée, mais n’est plus synchronisée.`,
    confirmJoin: `Synchroniser cet appareil avec ce lien${NB}? Sa progression sera fusionnée avec celle de l’autre appareil.`,
    never: 'Pas encore synchronisé.',
    syncing: 'Synchronisation en cours…',
    offline: 'Connexion impossible. Nouvel essai plus tard.',
    error: 'La synchronisation a échoué. Nouvel essai plus tard.',
  },
  // Mood prefixes on the form chips in settings; the indicatif is never named.
  moodShort: { Subjonctif: 'Subj.', Conditionnel: 'Cond.' },
  check: 'Vérifier',
  reveal: 'Voir la réponse',
  next: 'Tâche suivante',
  close: 'Fermer',
  speak: 'Écouter la phrase',
  irregular: 'irrégulier',
  group1: '1er groupe',
  group2: '2e groupe',
};


const SHORT = {
  'ind.present': 'Prés.',
  'ind.pc': `P.${NB}c.`,
  'ind.imparfait': 'Imp.',
  'ind.futur': 'Fut.',
  'subj.present': `S.${NB}pr.`,
  'subj.passe': `S.${NB}pa.`,
  'cond.present': 'Cond.',
};

// Short column label for a form; falls back to the first letters of its label.
export function shortForm(formId) {
  if (SHORT[formId]) return SHORT[formId];
  const f = formById(formId);
  return f ? `${f.label.slice(0, 4)}.` : formId;
}

// « Synchronisé le 4 décembre à 14:05. »
export function syncedLine(at) {
  const d = new Date(at);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `Synchronisé le ${day} à ${time}.`;
}

// One line for the sync status (see core/sync.js for the states).
export function syncStatusLine({ state, at }) {
  if (state === 'syncing') return S.sync.syncing;
  if (state === 'offline') return S.sync.offline;
  if (state === 'error' || state === 'conflict') return S.sync.error;
  return at ? syncedLine(at) : S.sync.never;
}

// Chip label for a form: « Passé composé », « Subj. présent ».
export function formChipLabel(f) {
  const short = S.moodShort[f.mood];
  return short ? `${short} ${f.label.toLowerCase()}` : f.label;
}

export const pct = (rate) => `${Math.round(rate * 100)}${NB}%`;

export function summaryLine(total, rate) {
  if (!total) return S.progress.none;
  return `${total}${NB}réponse${total > 1 ? 's' : ''}, ${pct(rate ?? 0)} juste${total > 1 ? 's' : ''}.`;
}

export function dueLine(n) {
  if (!n) return S.progress.dueNone;
  return `${n}${NB}paire${n > 1 ? 's' : ''} à réviser.`;
}

// The indicatif is the default mood and is never named: « Passé composé »,
// but « Subjonctif · Présent ».
const isIndicatif = (f) => f.mood === 'Indicatif';

// Form name in running text: « passé composé », « subjonctif présent ».
export function formName(formId) {
  const f = formById(formId);
  if (!f) return formId;
  return (isIndicatif(f) ? f.label : `${f.mood} ${f.label}`).toLowerCase();
}

export function formTitle(formId) {
  const f = formById(formId);
  if (!f) return formId;
  return isIndicatif(f) ? f.label : `${f.mood} · ${f.label}`;
}

// A conjugation pattern, by its model verb: « aller », « parler et 20 autres ».
// `count` is the number of verbs that follow the pattern, the model included.
export function patternLabel(model, count) {
  const others = count - 1;
  return others > 0 ? `${model} et ${others}${NB}autre${others > 1 ? 's' : ''}` : model;
}

// Hint under the sentence: « aller · irrégulier », « parler · 1er groupe », « finir · 2e groupe ».
export function verbHint(infinitive, group) {
  return `${infinitive} · ${group === 1 ? S.group1 : group === 2 ? S.group2 : S.irregular}`;
}

// Ends a phrase with a period unless it already ends with terminal punctuation.
function sentenceEnd(s) {
  const t = s.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

// French punctuation takes a non-breaking space: before : ; ? ! » and after «.
// Applied at render time so content files can be written with plain spaces.
export function frenchSpacing(text) {
  return text.replace(/ ([:;?!»])/g, ' $1').replace(/« /g, '« ');
}

// The cue as parts, without its trailing « → form », which the first line already
// names. The quoted example « En ce moment » comes back without quotes, italic.
export function cueParts(cue) {
  if (!cue) return null;
  const i = cue.lastIndexOf(' → ');
  const text = frenchSpacing(sentenceEnd(i < 0 ? cue : cue.slice(0, i))).replaceAll("'", '’');
  // split with a capture group: odd entries are the quoted parts
  return text.split(/«\s*([^»]*?)\s*»/)
    .map((part, n) => ({ text: part, italic: n % 2 === 1 }))
    .filter((p) => p.text);
}
