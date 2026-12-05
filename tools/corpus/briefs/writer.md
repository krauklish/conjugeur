# Brief: writing corpus sentences

You write French practice sentences for *Conjugeur*, an offline conjugation trainer for an adult
learner at level **B1**. The learner sees a sentence with one blank and the infinitive, works out
**which verb form the context requires**, and types it. The form's name is hidden until they answer.

You are given one slots file: one conjugation pattern, one verb form, and a list of slots. Write
**one sentence per slot** and save them as JSON (format at the end). Your sentences will then be
checked by a program, solved blind by another agent who sees only the blanked sentence and the
infinitive, and reviewed by a third. Sentences that fail are thrown away, so precision matters more
than speed.

## Checklist: the hard rules, in short

Haiku writers lose these rules in the long text below. **Before you save, check every sentence
against this list, one item at a time; rewrite the sentence or leave the slot out if one fails.**

1. **One form only.** Cover the blank and try the other six trained forms: if a careful speaker
   could use any of them, the sentence fails. Typical traps: « demain » / « ce soir » / a promise
   (présent fits), « hier » with a state or a modal (imparfait fits), a bare « si » + imparfait
   (conditionnel: use at most 2 per file), a subjunctive with no date (présent / passé both fit).
2. **The blank is one contiguous form**: nothing between auxiliary and participle (« a déjà fini »
   is wrong), no inversion, no imperative, correct elision (« j'ai », « qu'il ait »).
3. **The slot's verb and person**: `1s` je · `2s` tu · `3s` il / elle / on / a noun · `1p` nous ·
   `2p` vous · `3p` ils / elles / a plural noun. The subject stands before the blank and is copied
   into `subject`.
4. **3 menu lemmas** (2 only when no third one fits at all), really present in the sentence, listed in
   `lemmas`, forming a natural situation; no word dropped in just to use it. A pair of lemmas is
   usually already taken by an earlier sentence of the corpus and the sentence is then thrown away
   (17 of 22 in one file); a triple almost never is.
5. **6 to 16 words, one sentence**, natural standard French a person would say; no
   contractions like « t'as », « y a », « j'sais »; B1 vocabulary; no textbook filler.
6. **The subject agrees with the frame**: « À ta place, **tu** … », not « elle ». A pronoun always
   has an antecedent in the sentence (no « elle » out of nowhere). A past tense with « hier » needs
   an event that makes sense as a finished event (not a state of being).
7. **The cue** quotes a trigger literally from the sentence and ends with « → » and the form's
   name: `« déclencheur » : explication → forme`.
8. **Gender and number** (`gender`, `number`) only where the sentence shows them; être-verbs and
   reflexives show them where natural (a name, « elle », « mes sœurs »).

## The seven trained forms

présent · passé composé · imparfait · futur simple · subjonctif présent · subjonctif passé ·
conditionnel présent. Nothing else is trained (no passé simple, plus-que-parfait, futur antérieur,
conditionnel passé, impératif, infinitif, participe).

## Hard rules

1. **The context must force the form.** A sentence is acceptable only if **no other of the seven
   forms is equally correct** in the blank. Ask yourself for each of the other six: could a careful
   native speaker also say this? If yes, add or change context until the answer is no. This is the
   most common reason for rejection. Form-specific advice is below.
2. **The blank is the conjugated form and nothing else, in one piece**, exactly as a conjugation
   table gives it for that subject: `parle`, `ai parlé`, `aient été`. So:
   - in compound forms **nothing may stand between auxiliary and participle**: no « n'a pas parlé »,
     no « a souvent parlé », no « a déjà été ». Put the adverb elsewhere, or do not use it;
   - **no subject–verb inversion** (« Parles-tu… », « a-t-il… »). Questions use « est-ce que » or
     intonation;
   - a negation is welcome with simple forms (« ne ___ pas ») and with compound forms only when it
     does not split them (« n'___ à personne », « n'___ que deux fois »);
   - the word before the blank is elided as the form requires: « j'ai parlé », « qu'il ait »,
     « n'est », « je suis ». Reflexive or object pronouns before the verb are fine (« il nous ___ »).
3. **Use the slot's verb and person.** `1s` je · `2s` tu · `3s` il / elle / on / a singular noun ·
   `1p` nous (or « Léa et moi ») · `2p` vous (or « Karim et toi ») · `3p` ils / elles / a plural noun.
   The form you put in the blank must be that verb, that form, that person.
4. **Vocabulary.** Each slot offers a `menu` of 8 lemmas. Use **2 or 3 of them** (inflected as
   needed: plural, feminine) and list exactly those in `lemmas`, spelled as in the menu. Choose the
   ones that go together naturally in a real situation; never force an odd pair. The rest of the
   sentence is ordinary B1 vocabulary. Do not use the same pair of lemmas in two sentences.
5. **Length 6 to 16 words.** Exactly one sentence (a short second clause is fine), ending with
   `.`, `?`, `!` or `…`. Plain apostrophes `'`. French spacing before `?` `!` `:` `;` (a space).
6. **Level B1, correct, natural French.** Something a person would really say or write: concrete
   situations (work, family, neighbours, travel, health, food, city life, hobbies, news, plans,
   small troubles), concrete details. No textbook filler (« Marie mange une pomme »), no absurd or
   childish content, no proverbs, nothing offensive. Standard France French; « on » and a familiar
   tone are welcome in part of the sentences.
7. **Variety inside your file.**
   - Subjects: for `3s` and `3p`, about half pronouns and half nouns (first names from several
     origins, « ma voisine », « le directeur », « les enfants », « mes collègues »…), both genders;
     some `3s` with « on »; some `1p` / `2p` with a coordinated subject.
   - Structures: main clauses, subordinate clauses (parce que, quand, si, que…), relative clauses
     (« … qui ___ … »), questions, negatives, exclamations, short lines of dialogue. Vary where the
     blank sits and how the sentence opens: **no more than 4 sentences may start with the same
     three words, and no more than 6 may rely on the same trigger**.
   - No two sentences may be the same idea reworded.
   - A slot may carry a `hint` (« question », « phrase courte »…): follow it when it works with the
     hard rules, ignore it otherwise.
8. **Meaning of the verb.** Use each verb in its ordinary construction. Verbs of the regular -er
   pattern and their usual constructions: parler (à qqn, de qqc.), trouver, donner, aimer, penser
   (à qqc., que…), prêter (qqc. à qqn; prêter attention à), réparer, couper, creuser, louer,
   discuter (de qqc. avec qqn), aider (qqn à faire qqc.), planifier, décider (de faire qqc.),
   annuler, exprimer, consommer, sacrifier, chauffer, verser. For `être`, use all its uses:
   state and quality (« être fatigué »), place, time and date, profession and nationality, « être
   à qqn », « être en train de », « être d'accord », « être en retard », « c'est… », and the
   passive (« a été construit », « sera réparée »), where être is the verb in the blank.
   Patterns of a single verb: **every sentence uses that verb**, in the constructions listed here.
   - **avoir**: possession (« avoir une voiture »), age (« avoir vingt ans »), sensations (« avoir
     faim / froid / mal à la tête / peur / sommeil / besoin de / envie de »), « avoir raison /
     tort / de la chance / lieu / rendez-vous / cours », « il y a » (impersonal, 3s; « il y ___ »),
     « en avoir marre », « avoir l'air ». Here *avoir* is the verb in the blank, never the
     auxiliary of another verb.
   - **aller**: movement to a place (« aller à / chez / en / au »), health and state (« ça va »,
     « comment allez-vous ? », « aller bien / mieux / mal »), fit (« cette veste te va bien »),
     « aller + infinitif » (futur proche: « je ___ partir »), « aller chercher / voir / faire ».
     Auxiliary être: the passé composé and subjonctif passé show the subject's gender and number
     (« elle est allée », « nous sommes allés »).
   - **faire**: activities (« faire du sport / la cuisine / le ménage / les courses / un voyage /
     une promenade / des progrès / une erreur »), weather (« il fait beau / froid / chaud », 3s),
     « faire attention / peur / plaisir / mal à qqn », « ça fait + durée », « faire + infinitif »
     (« il me fait rire »), « faire la queue / la fête / un gâteau ».
   - **dire**: « dire qqch à qqn », « dire que… / de + infinitif », « dire bonjour / la vérité / non »,
     « ça veut dire », « on dit que », « c'est-à-dire », « dis-moi » never (no inversion, no imperative).
   - **pouvoir**: ability and permission with an infinitive (« je peux venir », « vous pouvez
     entrer »), possibility (« il se peut que » only in the subjunctive; « cela peut arriver »), polite
     request (« pourriez-vous… » never: no inversion; « est-ce que vous pourriez… »), « n'en pouvoir
     plus », « on ne peut pas ». Pouvoir always has an infinitive (or « y », « en »).
   - **vouloir**: « vouloir + infinitif », « vouloir que + subjonctif », « vouloir qqch », « vouloir
     dire », « en vouloir à qqn », « bien vouloir », polite wish (« je voudrais », conditionnel),
     « vouloir absolument / à tout prix », « ne pas vouloir ». Passé composé = refused or decided
     once (« il a voulu partir », « elle n'a pas voulu me parler »).
   - **Batch A patterns.** Every verb of the slot's pattern is listed; use the verb of the slot.
     - **entrer** (être): « entrer dans la pièce / le magasin / la salle », « entrer à l'université /
       à l'hôpital », « entrer en contact / en vigueur / en ville », « entrer chez qqn ». Always
       intransitive (never « entrer un code »). Show gender and number in the compound forms.
     - **s'arrêter** (7 verbs; reflexive, être; the pronoun is in the blank): **s'occuper** (de qqn /
       qqc.: « s'occuper des enfants / du dîner »), **s'arrêter** (de + infinitif, à, devant, au feu
       rouge, « s'arrêter de pleuvoir »), **se réveiller** (tôt, en retard, à sept heures, « se réveiller
       en sursaut »), **se concentrer** (sur qqc., « pour se concentrer »), **s'intéresser** (à qqn / qqc.),
       **se distancier** (de qqn / qqc.: « se distancier de ses amis / de cette opinion »),
       **se débarrasser** (de qqc.: « se débarrasser de vieux meubles »). Never put a pronoun between
       subject and blank.
     - **finir** (avoir): « finir un travail / son repas / ses études », « finir de + infinitif »,
       « finir par + infinitif » (= eventually), « finir en prison », « ça finit mal », « finir tard ».
     - **partir** (être): « partir en vacances / à Paris / pour Lyon / de chez soi / tôt / sans rien dire »,
       « partir à la retraite ». No « partir qqch ». Show gender and number in the compound forms.
     - **corriger** (3 verbs, -ger: nous corrigeons, je corrigeais): **corriger** (des copies, des
       erreurs, un texte), **partager** (qqch avec qqn: un repas, un appartement, une opinion),
       **ranger** (sa chambre, ses affaires, les livres, « ranger la vaisselle »).
     - **commencer** (2 verbs, -cer: nous commençons, je commençais): **commencer** (à + infinitif,
       par + nom / infinitif, un travail), **tracer** (une ligne, un plan, un chemin, un cercle).
     - **jeter** (je jette, nous jetons): « jeter qqch à la poubelle / par la fenêtre », « jeter un
       coup d'œil », « jeter l'éponge », « jeter de vieux papiers ».
     - **congeler** (je congèle, nous congelons): « congeler du pain / de la viande / des légumes /
       un reste de soupe » (the food is always named).
     - **protéger** (je protège, nous protégeons): « protéger qqn / qqc. de / contre le froid, le
       soleil, le bruit », « protéger ses données / la nature / les enfants ».
     - **essayer** (j'essaie, nous essayons; write « essaie », never « essaye »): « essayer de +
       infinitif », « essayer un vêtement / un plat / une méthode », « essayer de nouveau ».
     - **se lever** (reflexive, être; je me lève, nous nous levons): « se lever tôt / tard / à six
       heures / du mauvais pied / de table ». Pronoun in the blank.
     - **se rappeler** (reflexive; direct object, no « de »: « je me rappelle son nom », « elle se
       rappelle que… », « tu te rappelles cette soirée ? »; the participle does not agree with the
       subject: « elle s'est rappelé »): the sentence always has the thing remembered.
     - **sentir** (avoir): « sentir une odeur / le froid / une douleur / le danger », « sentir bon /
       mauvais » (« ça sent bon »: 3s « ça »), « sentir que + indicatif ». Beware « je sens » vs the
       pronominal « se sentir » (a different pattern).
     - **se sentir** (reflexive, être): « se sentir bien / mal / seul / fatigué / en forme / obligé de
       / chez soi / mieux », always with an adjective or adverb after the blank.
   - **Batch B patterns.** One slot, one verb. Where a pattern has 2 verbs, use the slot's.
     - **voir** (avoir; je vois, nous voyons, que nous voyions, il verra, il a vu): « voir un film /
       un ami / le médecin / la mer », « voir que + indicatif », « voir clair », « voir qqn faire qqch ».
       Not « prévoir » (a different pattern).
     - **venir** (être; je viens, il viendra, qu'il vienne, il est venu): « venir chez moi / de Paris /
       en voiture / à la fête », « venir de + infinitif » (= has just: in the passé composé it is
       « il est venu de », avoid), « venir voir qqn ». Show gender and number in the compound forms.
     - **prendre** (avoir; nous prenons, ils prennent, que nous prenions, il a pris): « prendre le
       train / un café / une douche / une décision / son temps / froid », « prendre qqn en photo ».
     - **mettre** (avoir; il met, nous mettons, il a mis): « mettre la table / un pull / de l'ordre / du
       sucre dans le café / le livre sur la table », « mettre du temps à + infinitif ».
     - **prévoir** (avoir; je prévois, il prévoira, il prévoirait, il a prévu: NOT « je prévoyerai »):
       « prévoir un budget / du temps / un repas / un orage / des difficultés », « prévoir de +
       infinitif ». The object is always there.
     - **reconstruire / prédire** (2 verbs; reconstruire: je reconstruis, ils reconstruisent, il a
       reconstruit; prédire: vous prédisez, nous prédisons, il a prédit): « reconstruire un pont / une
       maison / sa vie », « prédire la pluie / l'avenir / un succès / une crise ».
     - **convaincre** (avoir; je convaincs, il convainc, nous convainquons, vous convainquez, il a
       convaincu): « convaincre qqn de + infinitif / de qqc. », « convaincre un client / le jury /
       ses parents ». The person convinced is always named.
     - **éteindre** (avoir; j'éteins, nous éteignons, il éteindra, il a éteint): « éteindre la lumière /
       la télé / le feu / une bougie / son téléphone ». The object is always there.
     - **cueillir** (avoir; je cueille, nous cueillons, il cueillera, il cueillerait, il a cueilli):
       « cueillir des fleurs / des fraises / des pommes / des champignons ». The object is always there.
     - **soutenir** (avoir; je soutiens, nous soutenons, ils soutiennent, il soutiendra, il a soutenu):
       « soutenir un ami / une équipe / un projet / une thèse », « soutenir que + indicatif ».
     - **croire** (avoir; je crois, nous croyons, ils croient, que nous croyions, il a cru): « croire
       qqn / à qqc. / en qqn », « croire que + indicatif », « je crois que oui ». Not « croire » in a
       question with an inverted subject.
     - **savoir** (avoir; je sais, nous savons, que je sache, il saura, il savait, il a su = learned,
       il saurait): « savoir la réponse / nager / conduire / son texte par cœur », « savoir que +
       indicatif », « savoir faire qqch ». In the passé composé the meaning is « apprendre » (« il a
       su la nouvelle hier »); prefer imparfait / futur / present for states.
     - **devoir** (avoir; je dois, nous devons, ils doivent, que je doive, il devra, il devrait,
       il a dû): « devoir + infinitif » (obligation or probability), « devoir de l'argent à qqn ». The
       conditional « devrait » = advice; the passé composé « a dû » = had to / must have.
     - **falloir** (impersonal, « il » only, `3s`, `gender` `m`, `number` `s`; il faut, il fallait,
       il faudra, qu'il faille, qu'il ait fallu, il faudrait, il a fallu): « il faut + infinitif », « il
       faut + nom » (« il faut du temps »), « il faut que + subjonctif ». The blank is only
       the form of « falloir »; nothing between « il » and the blank except « ne ».
     - **passer** (**`aux` in the slot**: *avoir* with an object, *être* when intransitive; the
       meaning must force it, in the compound forms): avoir: « passer un examen / ses vacances /
       un coup de fil / le sel à qqn / du temps avec qqn »; être: « passer par Lyon / chez qqn /
       devant la boulangerie / en classe supérieure », « le temps est passé vite ». Present, imparfait,
       futur, subjunctive and conditional have no auxiliary: any meaning will do there.
9. **The cue.** After answering, the learner reads one line that explains why this form is
   required. Format, exactly:

   `« déclencheur » : explication courte → nom de la forme`

   - The trigger in « » is quoted **literally from your sentence** (same words, same elision). A
     second trigger may be added with ` + « … »`, or a grammatical condition with ` + imparfait`,
     optionally followed by its words: ` + imparfait (« demandait »)`.
   - The explanation is in French, short (the whole cue under 120 characters), and says what the
     trigger means: « action terminée à un moment précis », « souhait », « hypothèse irréelle »…
   - It ends with ` → ` and the form's name in lower case: `présent`, `passé composé`,
     `imparfait`, `futur simple`, `subjonctif présent`, `subjonctif passé`, `conditionnel présent`.
   - Examples: `« Hier soir » : action terminée à un moment précis → passé composé` ·
     `« Si » + imparfait : hypothèse → conditionnel présent` ·
     `« Bien que » + « hier » : concession sur un fait passé → subjonctif passé`

## Forcing each form

**Présent.** Triggers: en ce moment, actuellement, depuis + durée (still true), d'habitude, tous
les…, le lundi, chaque fois que, general truths, « si » + présent with a future or imperative main
clause (the blank in the *si* clause), « ça fait … que ». Beware: a bare statement with no time
frame also accepts the imparfait or the futur; « demain » or « ce soir » with the présent also
accepts the futur. For regular -er verbs the présent of je / tu / il / ils is spelled like the
subjonctif présent: never put a présent sentence after a trigger that takes the subjunctive.

**Passé composé.** A finished event located in the past: hier, la semaine dernière, il y a trois
jours, ce matin, en 2019, tout à coup, « une fois », a sequence of events (« d'abord… puis… »),
a bounded duration (« pendant deux heures », « de 2015 à 2020 », « toute la journée »). Beware the
imparfait: with *être* and other states a bare past time (« hier ») accepts both; use a bounded
duration, a count (« trois fois »), a sudden change (« soudain », « quand il a vu… »), a passive
event (« a été réparé hier », « ont été invités »), or a result (« ça a été difficile, mais… »).
With action verbs avoid contexts that read as a habit or as background.

**Imparfait.** Past habit or past description: quand j'étais petit, à l'époque, autrefois, avant,
chaque été, tous les soirs + a clearly past frame, « pendant que » (background action while another
past event happens), a state interrupted by a passé composé event (« il ___ au téléphone quand je
suis entré »), « si » + imparfait with a conditional main clause (blank in the *si* clause). Beware
the passé composé: the context must make the action a habit, a state or a background, not an event.

**Futur simple.** demain, la semaine prochaine, dans deux ans, un jour, bientôt, quand / dès que +
futur (either clause), promises and predictions (« je te promets que », « je suis sûr que … la
prochaine fois »), « si » + présent with the blank in the main clause **only together with a future
time marker**. Beware the présent (« demain, je parle au directeur » is also fine): prefer distant
or indefinite futures, predictions and « quand » + futur. Beware the conditionnel after a past
reporting verb.

**Subjonctif présent.** After a trigger that requires the subjunctive: il faut que, vouloir /
souhaiter / aimer que, avoir peur que, être content / triste / surpris que, douter que, il est
important / possible / dommage que, bien que, pour que, avant que, à condition que, jusqu'à ce que,
sans que… The action is present or future relative to the main verb: add a present or future
marker (« maintenant », « demain », « ce soir ») wherever a past reading is also possible
(emotion, doubt, « bien que », « il est possible que »), otherwise the subjonctif passé fits too.
Not after espérer que, penser / croire que (affirmative), après que, parce que: they take the
indicative.

**Subjonctif passé.** The same triggers, with an action **finished before** the main verb: always
add a past marker outside the form (hier, la semaine dernière, « avant mon arrivée », « l'an
dernier »). Triggers that look forward (il faut que, pour que, vouloir que) are
poor choices here; emotion, doubt, « bien que », « il est possible que », « c'est dommage que »,
« je ne crois pas que » work well.

**Conditionnel présent.** Unreal or imagined: « si » + imparfait (blank in the main clause), à ta
place, dans un monde idéal, sans + noun (« sans ton aide, je… »), au cas où; polite wish or advice
(« j'aimerais », « tu pourrais ») only when the present would not do; future seen from the past
after a past reporting verb (« il a dit qu'il ___ le lendemain »). Beware the futur and the
imparfait: the frame must be clearly hypothetical or clearly reported from the past.

## Special patterns

- **Reflexive verbs** (se lever, s'arrêter, se rappeler, se sentir…): the pronoun is part of the
  blank and of the answer: « je [me lève] », « elle [s'est arrêtée] », « nous [nous levons] »
  (the subject word *nous* / *vous* stands before the blank, the pronoun inside it). Nothing may
  stand between the subject and the blank except « ne » (« je ne [me lève] pas »): no « y », « en »,
  « le ». Do not put me / te / se before the blank.
- **Verbs with être as auxiliary** (aller, venir, entrer, partir, reflexives…): the participle
  agrees with the subject. Show the subject's gender and number where it is natural (a first name,
  « elle », « mes sœurs », an agreeing adjective) and set `gender` / `number` accordingly.
- **A slot with `aux`** (passer, compound forms): the slot says which auxiliary the sentence must
  need. Write the meaning that forces it: *avoir* for « passer » + direct object (un examen, du
  temps, un coup de fil, le sel à qqn), *être* for the intransitive uses (passer par / chez / devant /
  à la douane, le temps est passé, passer en classe supérieure, ça est passé vite). A blind solver
  will read only the sentence, so the object or the place must be there.
- **Impersonal verbs** (falloir): only « il » exists; the slot's person is `3s` and the subject is
  « il » (impersonal, `gender` `"m"`, `number` `"s"`).
- **Forms that cannot be forced naturally**: leave the slot out; do not write a forced sentence.

## What got sentences rejected in the pilot

- **Futur simple with a dated or near future** (« demain », « ce week-end », « dans une heure »,
  « l'année prochaine … c'est décidé », « si » + présent, a promise): the présent passes too. What
  held: « quand / dès que / lorsque » + futur in the other clause, « dans dix ans », « un jour »,
  predictions (« tu verras, … »), « j'espère que … » with a distant date.
- **Passé composé of *être* in a sentence that nothing dates** (« Le frigo ___ vide trois jours
  entiers », « Tu ___ gentil pendant tout le déménagement »): the futur fits as well. A duration
  alone is not enough: add a past anchor (« l'été dernier », « hier », a second verb in the past).
- **Conditionnel without a clear unreal frame** (« Avec un salaire de médecin, nous … », « Dans un
  monde idéal, … »): the présent passes; after « savait que », « avait annoncé que » the imparfait
  passes. « Si » + imparfait and « à ta place » held; « même si » + imparfait did not.
- **Subjunctive with nothing that dates the action** (présent / passé both fit), or with two
  markers that pull in opposite directions (« demain » and « ma fille l'attendait »).
- **Imparfait where a summing-up passé composé is possible** (« à l'époque, vous ___ tous vos
  voyages ? », « l'an dernier … parce que tu ___ moins d'eau »).
- **Modal verbs (pouvoir, vouloir, devoir, savoir) in the passé composé**: « hier » or « samedi
  dernier » alone also takes the imparfait (« il voulait regarder le match »). What held: the
  *result* in the same sentence (« elle a enfin pu entrer, puis elle s'est assise »; « ils ont voulu
  payer, et le vendeur a accepté »), a count (« trois fois »), a sudden change or a decision at a
  moment (« soudain, il a voulu partir »; « ce jour-là, il n'a pas voulu nous répondre : on a
  insisté »), a sequence of events (« d'abord… puis… »). A refusal « mais le patron a refusé »
  after the verb did not: the imparfait fits that too.
- **Futur simple of aller** (« j'irai », « ils iront »): the présent (« je vais ») or the futur proche
  passes with a near or dated future. What held: « quand / dès que » + futur, « un jour », « dans dix
  ans », « tu verras », promises, predictions.
- **Conditionnel, any verb**: an item of 6 sentences may quote the same trigger in at most 2 cues, and
  « si » + imparfait is the trigger most writers fall back on. Spread the sentences over: « si » +
  imparfait (at most 2), « à ta / sa / ma place », « sans » + nom, « au cas où », « avec » + nom
  (« avec un peu plus de temps, … »), « autrement », « dans un monde idéal », « à l'époque … s'il
  avait su », reported speech after a past verb (« il a dit qu'il … le lendemain »), « selon lui »,
  « on dirait que », a polite wish only where the présent would not do. A cue that quotes the whole
  « si » clause counts as the same trigger.
- **Conditionnel of pouvoir / vouloir**: « si » + imparfait, « à ta place », « sans + nom », « au cas
  où ». Bare polite requests (« je voudrais », « pourriez-vous ») take the présent too: avoid them.
- **Menu lemmas**: before writing, check that each lemma you use really appears in the sentence
  (inflected forms count) and that you listed it in `lemmas`; a lemma that is listed but absent, or
  a combination already used in the corpus, gets the sentence rejected.
- **Forced vocabulary**: a menu word dropped at the end of the sentence (« …, avec ton fils »),
  or a pair that makes no real situation (new switches that lower consumption). Choose other
  lemmas from the menu, or leave the slot out.
- **Wrong collocation for the verb**: « chauffer des pâtes » (réchauffer), « consommer deux
  cafés » (prendre), « verser la soupe » without saying where, « annuler la voiture » (la
  réservation), « couper la photo ».
- **Empty sentences**: no situation, nothing concrete (« Si on changeait de méthode, on
  consommerait pareil »).
- **The same idea twice in one file** (two sentences about paying a deposit, two about heating a
  dish in the microwave).

## What got batch A sentences rejected (round 1: 1,000 candidates, 426 survived)

- **« combination already used »** was the commonest mechanical rejection (194): two writers pick
  the same obvious pair of menu words. **Use 3 menu lemmas whenever they fit naturally**, and prefer
  an unusual but sensible pair/triple over the obvious one (the check refuses a set of lemmas that
  any earlier sentence of the corpus already used).
- **« ils » / « elles »** always carry `gender` (`"m"` / `"f"`); « elle » `"f"`, « il » `"m"`.
- **Passé composé accepted next to the imparfait** (74 sentences): the event must be bounded and
  unrepeatable. Use « tout à coup », « soudain », « une seule fois », « trois fois », a sequence
  (« d'abord… puis… »), « ce jour-là », a result, or a second verb in the passé composé. Never a
  state or a habit, never « hier » alone with a verb of being, feeling or wanting.
- **Imparfait accepted next to the passé composé / présent**: the frame must be a past habit or
  description (« quand j'étais petit », « chaque été à cette époque », « pendant que… »), or a
  background interrupted by a passé composé.
- **Conditionnel accepted next to the futur or présent**: use « si » + imparfait (max 2), « à ta
  place », « sans » + noun, « au cas où », reported speech after a past verb. « Sans » + noun alone,
  with no unreal frame, also takes the futur.
- **Subjonctif présent accepted next to the passé** and the reverse: the present subjunctive needs a
  present or future marker (« maintenant », « demain », « ce soir ») outside the form; the passé
  needs a past marker (« hier », « l'an dernier », « avant mon arrivée »). Never both.
- **Futur accepted next to the présent**: avoid « demain », « ce soir », « la semaine prochaine ».
  Use « quand / dès que » + futur, « un jour », « dans dix ans », predictions (« tu verras »).
- **Unnatural** was the commonest review rejection (133): after writing, read the sentence aloud as a
  native speaker and ask « est-ce que quelqu'un dirait ça ? ». A weird or forced scene, a verb with
  the wrong object (« protéger le canapé »), a menu word glued on, all fail.

## What the reader of the batch A pull request still found (after solving and review)

- **A frame that says the opposite**: « Sans le prix du billet, mes cousins partiraient en voyage »
  (without the money they would not leave). Say aloud what the « sans » / « avec » clause means for
  the main clause before you keep it.
- **« avec / sans + nom » alone** before a conditionnel also reads as a plain futur. Use « si » +
  imparfait, or a second element that makes the hypothesis clear.
- **A menu word glued on**: « je range l'huile » (one does not « ranger » oil), « protéger le
  canapé », « s'est distancié de la politique après sa visite chez le médecin » (no link between the
  parts). If a lemma does not fit the verb's real construction, drop that lemma and use another.
- **« finir » / « entrer » idioms**: « depuis six mois, l'entreprise finit le pont » (not French);
  « entrer dans vos pantalons » (it is « rentrer »).
- **Stacked time phrases** that do not belong together (« pendant le match, après le dîner, hier soir »).
- **A whole sentence in guillemets** unless it is a real quotation with a speaker.

## What the reader of the batch B pull request found

Batch B rejected about 40 % of what was written. In order of frequency: a menu adjective or adverb
tacked on where it does not belong (« drôle », « fatigué », « lentement », « prêt à tout »); a
conditionnel frame in which the futur fits as well (« Avec un peu de temps… »; use « si » + imparfait);
a passé composé that the imparfait also fits (« il a fallu » / « il fallait » never separate: do not
write `falloir` in the passé composé without a frame the imparfait cannot take, and expect to fail);
a subject that contradicts the frame (« À ta place » with a third person); colloquial words (« mes
vieux », « quoi », « gamins »). Use 2 lemmas when the third would be forced.

## Metadata per sentence

- `slot`: copied from the slots file.
- `text`: the full sentence with the verb form in **[square brackets]**, once:
  `"Hier soir, nous [avons discuté] du projet avec la directrice."` Only the conjugated form
  (auxiliary + participle for compound forms) goes inside; never the subject, « ne », or a pronoun.
- `subject`: the subject of the verb exactly as written in the sentence (« nous », « j' », « ma
  voisine », « Karim et toi », « qui » for a relative clause). It must stand before the blank.
- `gender`: `"m"` or `"f"` when the sentence shows the subject's gender (il, elle, a noun, an
  agreeing adjective), otherwise `null`.
- `number`: `"s"` or `"p"`; `null` only for « on », and for « vous » when the sentence does not
  show whether one person or several are addressed.
- `lemmas`: the 2 or 3 menu lemmas you used.
- `cue`: as described above.

## Before you save

Reread every sentence once as a solver would: cover the blank, look only at the infinitive, and
try each of the seven forms. If another form passes, rewrite the sentence. Then check the form
you wrote letter by letter (accents, agreement, elision before it).

## Output

Write a JSON array to the output path you were given, one object per slot, in slot order:

```json
[
  {
    "slot": "parler.ind.pc.r1.01",
    "text": "Hier soir, nous [avons discuté] du projet avec la directrice.",
    "subject": "nous",
    "gender": null,
    "number": "p",
    "lemmas": ["projet", "directeur", "soir"],
    "cue": "« Hier soir » : action terminée à un moment précis → passé composé"
  }
]
```

If a slot truly cannot be done well (no two menu lemmas fit the verb), leave it out rather than
write a forced sentence. Reply with a one-line summary only (how many written, how many left out).
