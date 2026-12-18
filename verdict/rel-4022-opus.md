# Relecture Opus — PR #4022 (offre de priorité, lot A)

- Tête relue : `f61b5ba1` (brouillon), diff lu par `gh pr diff 4022`, code autour lu à la tête de la PR.
- Lecture seule : rien n'a été poussé sur la branche de la PR.

## VERDICT = A CORRIGER

Le changement d'horaire (avant 9 h → 11 h le jour ouvré suivant) est juste et suit le texte de l'avenant
(`_v10/textes-v10/avenant.ts:17-18`). Les trois autres correctifs ont des défauts : l'un fait perdre une
demande à l'apporteur, un autre ne marche pas du tout en production, le troisième affiche un texte faux.

Contexte qui limite le risque immédiat : `regimeDemande` rend toujours `false` (`garde.ts:96-101`, lot L8 non
écrit), donc aucune ligne `garde_v3` n'existe en production aujourd'hui. Ces défauts se déclencheront dès que
L8 sera livré. Ils doivent être corrigés avant.

## Défauts

### 1. GRAVE — Interrupteur éteint : l'apporteur ne peut plus accepter l'offre, puis la perd au titre de l'art. 3.5
`src/server/equipe/demandes/garde.ts:695-706` (avec `garde-clic.ts:96` et `garde.ts:568-570`)

Quand l'interrupteur est éteint, le clic « Je prends » est refusé (`garde-clic.ts:96` → `indisponible`). Les offres
en cours restent pourtant ouvertes jusqu'à leur heure limite : jusqu'à ~66 h, par exemple du vendredi 16 h 30 au
lundi 11 h. La carte affiche toujours « Offre ouverte jusqu'à… » et le bouton. À l'heure limite, la PR les passe
maintenant dans `passerEcheances` avec la **vraie** `priseEnCharge` : seuls l'e-mail et l'alerte sont coupés.
L'offre devient donc « caduque sans acceptation » alors que la Société a refusé l'acceptation. Une prise en charge
de l'art. 3.5 est créée, l'entreprise n'est plus déclarable pour personne, et l'apporteur lit « vous ne touchez pas
de commission sur cette demande » (avenant). L'offre est un engagement unilatéral de la Société avec un délai :
la Société ne peut pas la retirer avant ce délai puis invoquer l'absence d'acceptation. C'est aussi contraire
au [X].15 cité en `garde.ts:74-75` (retour à la v1 seulement avec 30 jours de préavis).
Correctif attendu (une des deux voies) :
- garder le clic ouvert pour les offres DÉJÀ posées jusqu'à leur heure limite. Seule la pose de nouvelles offres
  suit l'interrupteur, ce que `poserGarde` fait déjà ;
- ou, interrupteur éteint, fermer ces offres avec un motif distinct (ex. `garde_suspendue`), sans `priseEnCharge`
  3.5 et sans texte « Offre terminée / non déclarable ».
Ajouter un test : offre posée, interrupteur coupé, échéance → aucune prise en charge 3.5.
L'en-tête du fichier (`garde.ts:4-5`, « éteint : aucune écriture ») est aussi devenu faux.

### 2. GRAVE — La détection des demandes de TEST lit du texte chiffré : elle ne marche jamais en production
`src/server/equipe/demandes/garde-test.ts:15` et `:402-406` (diff), `src/server/equipe/demandes/suivi-garde.ts:183`

`submission.contactName` et `contactEmail` sont stockés chiffrés (`encryptPii`, format `enc:v1:<hex>…`, voir
`unified-contact/traiter.ts:332-333`). `estSoumissionDeTest` passe la valeur brute de la base à
`ficheDeTestProbable`. Un texte chiffré ne finit jamais par `@axion-ia.com`, et l'hexadécimal ne contient ni
« test » ni « essai ». Résultat en production : aucune demande n'est jamais reconnue comme un test. L'alerte
Telegram part toujours et les compteurs comptent toujours. Le n° 4 de la PR est donc sans effet. Les tests
unitaires passent seulement parce que les doublures donnent du texte en clair.
Correctif : `decryptPii(...)` avant `ficheDeTestProbable` (dans `estSoumissionDeTest`), et un test avec une
valeur chiffrée par `encryptPii`.
Remarque argent : une demande de test portant un vrai SIREN déclenche toujours la `priseEnCharge` 3.5
(`garde.ts:568-570`), qui bloque une vraie entreprise pour tous les apporteurs. La PR n'y touche pas, mais
« rien n'est supprimé » ne veut pas dire « sans effet ».

### 3. GRAVE (contrat et confiance de l'apporteur) — Un doublon fermé s'affiche « Offre terminée… non déclarable (art. 3.5) »
`src/server/equipe/demandes/garde-repository.ts:45` + `garde.ts:536-552` → `CarteGarde.tsx:174`, `textes-garde.ts:20`

`MOTIF_DOUBLON_CLOS` est ajouté à `MOTIFS_REPRISE_GARDE`, donc `etatGardeDepuisLigne` rend `REPRISE` pour un doublon
fermé. L'espace de l'apporteur affiche alors `termineeLigne` : « Axion-IA.com s'est occupé de cette demande… l'entreprise
n'est pas déclarable pendant cette prise en charge (article 3.5) ». Cas concret : l'apporteur a accepté l'offre
d'origine, l'entreprise lui est réservée, et il a reçu l'e-mail du doublon (« déjà offerte ou réservée pour vous,
rien de plus à faire »). Le lendemain, la carte du doublon lui dit qu'il a perdu l'entreprise, à côté de la
carte d'origine « réservée ». Aucune prise en charge n'a été créée, donc le texte est faux. Avec l'avenant
(« Axion-IA.com reprend la demande ; vous ne touchez pas de commission »), cette carte peut se lire comme une perte
de commission sur une entreprise qu'il tient.
Avant la fermeture, la carte d'un doublon reste aussi `GARDEE` : la frise montre « Offre en cours »
(`garde-vue.ts:57`), sans heure limite ni bouton ni explication.
Correctif : un état ou un texte propre au doublon. Pendant l'offre : « Même entreprise que votre demande du … :
rien de plus à faire ». Après fermeture : pas de `termineeLigne`. Alternative : ne pas classer
`garde_doublon_clos` en `REPRISE` (et mettre à jour `garde-vue`/`CarteGarde`). Ajouter un test de rendu de la
carte d'un doublon fermé.

### 4. MOYEN — Interrupteur éteint : demande reprise par la Société sans aucune alerte
`src/server/equipe/demandes/garde.ts:698-702`

L'objet `muet` coupe l'alerte Telegram interne en même temps que l'e-mail à l'apporteur. Cette alerte est
pourtant le seul signal qu'une demande revient à la Société, et le client a reçu une heure promise
(`promesseClientAt`). Interrupteur éteint, la demande ne se voit que dans la pastille de la console. L'e-mail à
l'apporteur doit être coupé, l'alerte interne non. Si le défaut n° 1 est corrigé par la voie « motif distinct »,
garder une alerte interne dédiée.

### 5. MOYEN — Les doublons fermés restent dans « Prises en charge par la Société » et dans la pastille « à appeler »
`src/server/equipe/demandes/suivi-garde.ts:141` (`classer` : `REPRISE` → `prise_en_charge`) et `:441`
(`compterGardesAFaire` : `repriseAt not null`)

La PR annonce une fermeture « sans prise en charge ». Pourtant la console range le doublon parmi les prises en
charge et le compte « à appeler » jusqu'à ce que `rappelAxionAt` soit posé. La Société est alors invitée à
appeler le client d'une entreprise réservée à l'apporteur, et le compteur double chaque doublon. Correctif :
exclure `repriseMotif = garde_doublon_clos` de la catégorie et du compteur, ou décider explicitement que la Société
rappelle aussi ces contacts (et le dire dans le texte).

### 6. MINEUR — `compterGardesAFaire` plafonné à 1 000 lignes sans le dire
`src/server/equipe/demandes/suivi-garde.ts:436`

On est passé de `count` à `findMany take: 1000` : la pastille plafonne en silence à 1 000. C'est sans gravité au
volume actuel, mais il faut le commenter ou compter `count − tests`.

### 7. MINEUR (antérieur à la PR, à noter pour L8) — L'avenant promet un rappel que le code n'envoie que sur option
`_v10/textes-v10/avenant.ts:19` (« Un rappel vous est envoyé 1 h avant l'heure limite ») contre
`garde.ts:415-420` (rappel SEULEMENT si l'apporteur l'a coché, non coché par défaut). Il faut aligner le texte
avant que l'avenant ne soit signé.

## Ce qui est bon
- `heureLimiteGarde` (`src/lib/equipe/garde-demande.ts:89-97`) : la branche « avant 9 h → jour même » est retirée.
  Jour ouvré de 9 h à 16 h exclu → 18 h ; sinon → 11 h du premier jour ouvré strictement suivant. C'est conforme
  à l'avenant et au texte de la console (`reglages-lecture.ts:31`). Les tests (fin de semaine, 08:59,
  07:59:59.999Z, 24/12) sont justes.
- Le refus du clic sur un doublon côté serveur (`garde-clic.ts:133`) est placé dans la transaction, avant
  l'écriture : pas de course.
- La fermeture d'un doublon est conditionnée sur `promesseClientAt: null`, `repriseAt: null` et
  `rappelPersonneAt: null` : idempotente, aucun doublement.
- Le doublon prend l'heure limite de l'offre d'origine quand elle court encore (`garde.ts:300-315`), avec un repli
  sur sa propre heure limite. Aucune demande n'est laissée sans échéance.

## Dépôt public
Aucun montant ni secret dans le diff. L'adresse `will@…` des doublures de test figure déjà dans une vingtaine de
fichiers du dépôt : rien de nouveau.
