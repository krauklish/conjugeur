// Core vocabulary of the sentence corpus: the lemmas sentences are built around,
// so that the same words come back again and again in different company.
//
// NOT shipped with the app (the app only needs the finished sentences): it is
// read by the planner, which offers lemmas to the sentence writers, and by the
// validator, which checks that the lemmas a sentence claims are really in it.
//
// Two sources, kept apart by `src`:
//   lesson  the owner's lesson vocabulary, from the french-base repo
//           (base/vocab.json at commit b095aba, entries without needs_review;
//           verbs left out: the trained verbs are the verbs of a sentence).
//           The planner offers these more often.
//   core    general B1 words added here so that every sentence has everyday
//           people, places, objects and time expressions to work with.
//
// Line format, one category per block:  lemma[/gender][=form|form…]
//   gender m, f, mp, fp for nouns (documentation for writers); none for others
//   forms  inflected forms the default rules do not find (yeux, travaux, belle)
// A lemma of several words (« en retard ») is matched as a phrase.

const BLOCKS = {
  lesson: {
    people: `mère/f neveu/m nièce/f mari/m voisin/m=voisine|voisines cuisinier/m=cuisinière|cuisinières
      programmeur/m=programmeuse|programmeuses citoyen/m=citoyenne|citoyennes présentateur/m=présentatrice|présentatrices
      chômeur/m=chômeuse|chômeuses adolescent/m=adolescente|adolescentes gardien/m=gardienne|gardiennes débutant/m=débutante|débutantes`,
    places: `banlieue/f serre/f sentier/m département/m bâtiment/m ambassade/f prison/f station/f pays/m mosquée/f
      tour/f parc/m palais/m puits/m archipel/m réserve/f Japon/m Corée/f Hongrie/f Royaume-Uni/m`,
    nature: `arbre/m branche/f sapin/m chêne/m bouleau/m=bouleaux pommier/m pierre/f feu/m=feux cendre/f fougère/f lierre/m`,
    objects: `trottinette/f écouteurs/mp avion/m télé/f laisse/f yaourt/m crème/f purée/f pâtes/fp prune/f os/m
      baignoire/f frigo/m congélateur/m câble/m interrupteur/m canapé/m ordures/fp pancarte/f mégot/m acier/m boule/f cloison/f`,
    activities: `réunion/f rencontre/f conférence/f cours/m colloque/m concours/m hockey/m escalade/f randonnée/f
      cueillette/f émission/f projet/m démarche/f parcours/m protestation/f`,
    ideas: `idée/f compétence/f gestion/f salaire/m défaut/m modèle/m tendance/f cerveau/m=cerveaux droit/m façon/f
      architecture/f mondialisation/f processus/m domaine/m titre/m méthode/f intérêt/m théorie/f
      patrimoine/m loi/f vision/f prévention/f moitié/f classe/f parti/m ambiance/f avenir/m`,
    qualities: `inconnu fatigué proche seul puissant audacieux=audacieuse|audacieuses naturel ennuyeux=ennuyeuse|ennuyeuses
      préféré expatrié poli sportif sain immigré festif sucré ensoleillé méticuleux=méticuleuse|méticuleuses agité pareil
      ukrainien norvégien`,
  },
  core: {
    people: `ami/m=amie|amies collègue/m enfant/m frère/m sœur/f fils/m fille/f parents/mp grand-mère/f=grands-mères grand-père/m=grands-pères
      cousin/m=cousine|cousines professeur/m médecin/m directeur/m=directrice|directrices client/m=cliente|clientes
      étudiant/m=étudiante|étudiantes patron/m=patronne|patronnes chef/m touriste/m serveur/m=serveuse|serveuses
      boulanger/m=boulangère|boulangères infirmier/m=infirmière|infirmières équipe/f famille/f gens/mp`,
    places: `maison/f appartement/m cuisine/f chambre/f jardin/m bureau/m=bureaux école/f université/f ville/f village/m
      quartier/m rue/f marché/m magasin/m restaurant/m café/m gare/f aéroport/m hôpital/m=hôpitaux bibliothèque/f
      musée/m plage/f montagne/f campagne/f forêt/f mer/f lac/m pont/m étranger/m`,
    objects: `voiture/f vélo/m train/m bus/m téléphone/m ordinateur/m livre/m journal/m=journaux lettre/f message/m
      clé/f sac/m valise/f billet/m cadeau/m=cadeaux photo/f table/f porte/f fenêtre/f lampe/f manteau/m=manteaux
      chaussures/fp pain/m fromage/m soupe/f gâteau/m=gâteaux thé/m eau/f=eaux vin/m huile/f lait/m bois/m argent/m
      facture/f loyer/m`,
    activities: `travail/m=travaux vacances/fp voyage/m fête/f repas/m dîner/m petit-déjeuner/m film/m concert/m
      match/m promenade/f examen/m rendez-vous/m entretien/m stage/m déménagement/m anniversaire/m mariage/m
      sport/m musique/f`,
    ideas: `problème/m question/f réponse/f solution/f décision/f erreur/f conseil/m avis/m nouvelle/f histoire/f
      langue/f mot/m habitude/f santé/f chance/f peur/f envie/f temps/m bruit/m silence/m politique/f prix/m
      retard/m choix/m règle/f secret/m souvenir/m`,
    time: `matin/m soir/m nuit/f week-end/m semaine/f mois/m année/f été/m hiver/m printemps/m automne/m
      lundi/m samedi/m dimanche/m hier demain aujourd'hui maintenant bientôt longtemps toujours souvent
      parfois jamais déjà encore tard tôt`,
    qualities: `grand=grande|grands|grandes petit=petite|petits|petites jeune vieux=vieil|vieille|vieilles
      nouveau=nouvel|nouvelle|nouveaux|nouvelles beau=bel|belle|beaux|belles bon=bonne|bons|bonnes mauvais
      heureux=heureuse|heureuses triste content malade calme tranquille gentil=gentille|gentils|gentilles sérieux=sérieuse|sérieuses
      drôle timide fier=fière|fiers|fières inquiet=inquiète|inquiets|inquiètes prêt occupé libre difficile facile
      important possible cher=chère|chers|chères froid chaud propre sale plein vide`,
    manner: `ensemble vite lentement doucement fort calmement franchement vraiment`,
  },
};

function parseEntry(raw, src, cat) {
  const [head, forms = ''] = raw.split('=');
  const [lemma, gender = null] = head.split('/');
  return { lemma, gender, src, cat, forms: forms ? forms.split('|') : [] };
}

export const VOCAB = Object.entries(BLOCKS).flatMap(([src, cats]) => Object.entries(cats)
  .flatMap(([cat, text]) => text.trim().split(/\s+/).map((raw) => parseEntry(raw, src, cat))));

const byLemma = new Map(VOCAB.map((e) => [e.lemma, e]));
export const vocabEntry = (lemma) => byLemma.get(lemma) ?? null;

// Words of a sentence, lower case, apostrophes as separators (« l'arbre » → l, arbre).
// Hyphenated words stay whole (« week-end », « grand-mère »).
export function wordsOf(text) {
  return text.normalize('NFC').toLocaleLowerCase('fr').replace(/[’']/g, "' ")
    .split(/[^\p{L}\p{N}'-]+/u).map((w) => w.replace(/'$/, '').replace(/^-+|-+$/g, '')).filter(Boolean);
}

// Regular inflections of a lemma: plural, feminine, and the common endings
// that change (-al → -aux, -if → -ive, -er → -ère, -ien → -ienne, -el → -elle).
export function inflections(lemma) {
  const l = lemma.toLocaleLowerCase('fr');
  const out = new Set([l, `${l}s`, `${l}e`, `${l}es`, `${l}x`]);
  const swap = (from, to) => { if (l.endsWith(from)) for (const t of to) out.add(l.slice(0, -from.length) + t); };
  swap('al', ['aux', 'ale', 'ales']);
  swap('if', ['ive', 'ives']);
  swap('er', ['ère', 'ères']);
  swap('ien', ['ienne', 'iennes']);
  swap('el', ['elle', 'elles']);
  swap('eil', ['eille', 'eilles']);
  return out;
}

// Is the lemma used in the text, in any of its forms?
export function hasLemma(text, lemma) {
  const e = vocabEntry(lemma);
  const l = lemma.toLocaleLowerCase('fr');
  const words = wordsOf(text);
  if (l.includes(' ') || l.includes("'")) {
    return wordsOf(text).join(' ').includes(wordsOf(l).join(' '));
  }
  const accepted = inflections(lemma);
  for (const f of e?.forms ?? []) accepted.add(f.toLocaleLowerCase('fr'));
  return words.some((w) => accepted.has(w));
}
