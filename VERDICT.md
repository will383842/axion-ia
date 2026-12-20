# Verdict : recette finale du lot « appel réel » (PR #4186)

- **Tête relue** : `07280b072c9c40b5d02f1b097dcbc7430b5403cc` (`claude/appel-assemblage`).
- **Corrections** : branche `claude/appel-recette-finale` (tête `2c6fd790`), PR #4204 en brouillon, base `claude/appel-assemblage`.
- **Version** : 2 (A, B, C, D).
- **Mise à jour de la branche relue pendant la recette** : elle est passée à `ce7ff740`. Elle a repris le premier
  commit de #4204 (`900669e9`, points 1 à 4), et l'autre routine a ajouté « le sujet choisi par le client avant la
  prise » (`6fa6af68`), qui n'a **pas** été relu ici. Sur `ce7ff740`, les tests de l'espace, de `src/lib/equipe` et du
  point 1 passent (111 fichiers, 1 577 tests). #4204 a été fusionnée (`fa1300c9`) et le parcours 29 (k) a été repris ensuite (`abdb0eb2`) : toutes les corrections de cette recette sont dans `claude/appel-assemblage` (tête `e4fe1c8a` au moment de cette mise à jour).

## Verdict : À CORRIGER sur la tête relue ; BON AVEC RÉSERVES une fois #4204 reprise

La tête relue porte un défaut bloquant (point 1) et 21 tests Postgres rouges. Avec #4204, il reste deux défauts
importants non corrigés (5 et 5 bis, même cause : l'état « attribuée ») et des réserves à trancher avant la fusion
(6, 7, 8).

Sur la tête relue, un défaut bloquant et trois défauts importants. Ils sont corrigés sur `claude/appel-recette-finale`,
chacun avec un test qui rougit sans le correctif (vérifié en retirant le correctif puis en le remettant).

## Défauts corrigés (branche `claude/appel-recette-finale`)

### Bloquant

1. **Une demande close par la déclaration d'un autre apporteur s'affichait « à appeler ».**
   `src/lib/equipe/etat-rappel.ts` (`motifDeFin`) ne connaissait pas l'état `close_autre` : la reprise posée par la
   clôture la faisait passer « Axion-IA.com doit appeler maintenant », puis en alerte, dans la file d'appels, la file de
   rappel, le compteur du menu et le résumé du jour. Scénario : l'option de A est close parce que B a réservé
   l'entreprise ; l'équipe voit la demande de A à appeler et appelle un client désormais suivi par B. Un « pas joint »
   noté ensuite l'aurait même fait entrer dans les relances du client.
   Correctif : fin « entreprise réservée par un autre apporteur » (phase terminée) ; le résumé du jour écarte l'état ;
   la fiche console dit « Demande close : un autre apporteur a réservé l'entreprise » ; les deux libellés
   « demande rendue à l'équipe » de ce cas sont retirés.
   Test : `src/server/equipe/demandes/__tests__/demande-close-autre-terminee.spec.ts` (5 sur 6 rouges sans le correctif).

### Importants

2. **Le numéro du client restait visible après un contact noté, sans accord pour être rappelé.**
   `appel-vue.ts`, état « contact » : la carte gardait `sansTelephone: false`. Correctif : sans accord (faux ou inconnu),
   le numéro n'entre plus dans la vue, quel que soit l'état (prise, essai, contact).
   Test : `demandes/appel/__tests__/telephone-sans-accord.spec.tsx` (6 rouges sans le correctif).
3. **La clôture « ne pas retenir » d'un examen échouait si la fiche de la page avait été retirée.** La trace du
   courrier se rattachait à la fiche (clé étrangère), la demande non : erreur générique, examen impossible à clore.
   Correctif : la trace est gardée sans rattachement quand la fiche n'existe plus (le rejeu du courrier ne lit pas ce
   rattachement). Test : les tests Postgres `suites-examen-appel.spec.ts` rougissent sans le correctif.
4. **21 tests Postgres rouges sur la tête relue** (`suites-examen-appel.spec.ts` 20, `commission-examen-affichage.spec.ts` 1).
   Cause : la réunion des courriers et de l'examen a rendu les faits obligatoires pour « ne pas retenir », les tests de
   l'examen ne les passaient pas. Tests alignés (faits fournis ; courrier absent de ces essais, comme le prévoit le
   contrat des dépendances).

## Défauts non corrigés

### Importants

5. **Demande attribuée au même apporteur : l'espace dit « Axion-IA.com s'en occupe ».** L'attribution pose l'état
   `attribuee`, que `construire-appel.ts` ne connaît pas (état « inconnu »). L'e-mail dit au contraire « retrouvez-la
   dans votre espace ». **Vu à l'écran** (essai Playwright, option prise puis attribution à ce même apporteur) : la
   carte dit « Axion-IA.com s'occupe de cette demande ». Fichier tenu par l'autre routine, défaut non bloquant
   (interrupteur de l'affectation forcée éteint) : à traiter là-bas (état « attribuée » avec coordonnées selon
   l'accord, ou e-mail reformulé).
5 bis. **La même demande attribuée reste « à appeler » pour l'équipe.** `etat-rappel.ts` ne connaît pas non plus
   `attribuee` : sans reprise, la ligne passe « Axion-IA.com doit appeler maintenant », puis en alerte (constaté dans
   l'essai : l'entreprise reste dans la file d'appels après l'attribution). Même famille que le point 1 ; non corrigé
   ici car la règle voulue (terminée, ou « chez un apporteur ») est à décider avec le point 5.
6. **Les effets nouveaux de l'examen dépendent du même interrupteur que l'examen de `main`** (`equipe.console_appels`) :
   courrier à l'apporteur, présentation démentie, annulation ou reprise de commission. Interrupteur éteint : rien ne
   part (point A3 tenu). Mais s'il est déjà allumé en production, ces effets partent dès la fusion, y compris le rejeu
   quotidien des lignes déjà « non retenues ». À vérifier avant la fusion.
7. **Date de validation antérieure à la réception** (point A2) : aucun délai négatif, aucun montant faussé (aucun calcul
   ne soustrait ces deux dates ; les bornes d'examen ne lisent ni l'une ni l'autre ; la couverture d'une commande se
   juge sur le même début pour toutes). Mais une protection de six mois comptée depuis un acte antérieur à la
   déclaration est raccourcie d'autant, et l'annonce affiche « validée le » avant « présentée le ». Règle à arbitrer
   (borner le début de protection à la déclaration, ou l'écrire).
8. **Aucune étape de la CI ne lance les 25 tests Postgres du lot** (liste plus bas) : c'est ce qui a laissé passer le
   point 4. Seul `isolation-entre-apporteurs.spec.ts` est lancé (Gate D). `ci.yml` non modifié, comme demandé.

### Mineurs

9. « Ma page » et son export donnent le numéro sans regarder l'accord (déjà vrai sur `main`, interrupteur éteint).
10. Clôture par un autre apporteur : l'heure du jugement est prise avant la transaction relancée ; l'échec d'écriture
    conditionnelle n'est pas traduit en message de conflit ; une option posée sur un SIRET sans SIREN n'est pas close.
11. Deux envois du régime appel suivent un autre interrupteur que les autres (rattrapage de la proposition ; e-mail
    « attribuée ») ; le bouton « demander le message » reste visible quand la réception est éteinte et mène à un refus.
12. Libérations de virement en examen lues sans filtre ; une panne de lecture de l'examen arrête désormais toute
    l'étape commissions du passage quotidien ; deux fonctions identiques (`debutDePrise`, `debutDeLIntervalle`).
13. `tests/integration/equipe/examen-appel-simultane.spec.ts` (opt-in, hors CI) : 4 rouges, son mini-schéma ne porte
    plus les colonnes que l'examen assemblé lit. Test à remettre à niveau.

## Points A tranchés

| Point | Résultat |
| --- | --- |
| 1. `close_autre` terminée, aucune tâche de fond | **Défaut 1, corrigé.** Tâches de fond : aucune n'agit (échéance, rattrapage, alertes, rappels sans suite, à relancer, courrier et bornes d'examen, passage quotidien filtrent tous la reprise ou l'état). |
| 2. validation avant réception | Aucun calcul faussé ; réserve 7 (règle). |
| 3. interrupteurs éteints | Aucune écriture `appel_v4`, aucun courrier, aucun écran changé sans un interrupteur allumé. Réserve 6. |
| 4. « aucun échange » et attribution de l'équipe | Tenu côté serveur : une présentation portant une attribution forcée n'est jamais démentie (relu sous verrou), les tâches de fond l'écartent. |
| 5. téléphone selon l'accord | **Défaut 2, corrigé.** Côté équipe, la file affiche le numéro (appel d'Axion-IA.com, comme sur `main`). |

Imports morts : aucun (ESLint). Effets pendant une transaction : aucun envoi, alerte ni mise en file.

## B. Tests joués (bac à sable : Postgres 16 + pgvector migré, Redis local)

| Contrôle | Résultat |
| --- | --- |
| Tests unitaires du diff (59 fichiers, 4 lots) | 1 167 passés |
| Tests liés aux correctifs (examen, console, files, résumé, `src/lib/equipe`) | 1 243 passés, 36 sautés |
| Tests Postgres du diff (14 fichiers) | tête relue : 21 rouges ; après correctifs : tous verts |
| Autres tests Postgres `apporteurs` et `equipe` (12 fichiers + opt-in) | verts, sauf `examen-appel-simultane` (défaut 13) |
| `tests/unit/ci` + a11y, limites, délai e2e | 2 293 passés, 11 sautés |
| tsc (crochet de commit) | vert |
| ESLint `--max-warnings=0`, Prettier (154 fichiers) | verts |
| Construction (`next build --webpack`, comme Gate B) | verte |
| Poids (`bundle:check`, `bundle:apporteur`) | verts : shell 129,5 / 139 kB, `/appel` 14,07 / 110 kB, espace apporteur 105,14 / 110 kB, somme publique 259,66 / 302 kB ; toutes les pages de l'espace sous leur plafond |

Tests Postgres qu'aucune étape de `ci.yml` ne lance : tous ceux de `tests/integration/apporteurs/` sauf
`isolation-entre-apporteurs.spec.ts` (19 fichiers), et les 5 de `tests/integration/equipe/` (dont 3 opt-in par
variable : `appel-equipe-simultane`, `examen-appel-simultane`, `a-relancer`).

## C. Parcours par l'interface (Playwright, Chromium, application construite, base locale migrée et semée comme Gate B)

| Parcours | Résultat |
| --- | --- |
| 05 commissions, en entier | 6 passés, 2 sautés (pas de stockage de fichiers, comme en CI) |
| 27, 28 (360 et 1280 px), 29 | 37 passés, 1 marqué « à faire » dans le fichier (le formulaire seul ne crée pas d'offre : avenant non en vigueur) |
| 29 (k), ajouté : un autre apporteur réserve pendant l'option | passé : espace « plus disponible », passage planifié sans reprise, absent de la file d'appels, « Terminé · entreprise réservée par un autre apporteur » dans la file de rappel |
| 00, 06 à 10, 12 à 15, 18 à 20, 23 à 26 (premier serveur) | 86 passés, aucun échec, 71 sautés : 19, 20 et 23 à 26 faute d'interrupteur sur ce serveur (rejoués ci-dessous), 00 (pas de Mailpit), quelques cas de 14, 15, 18 et 20-déclaration (stockage de fichiers ou motif écrit dans le fichier) |
| 19 et 20, second serveur avec supports et kit (comme la CI) | 10 passés |
| 23 à 26, serveur avec l'espace V10 allumé | 29 passés, 6 sautés, **13 rouges qui existent à l'identique sur `main`** (55978a96, construit et joué de la même façon : mêmes 13 cas, 23.*.a taille du menu, 24.*.a et 24.*.c, 25.*.b et 25.*.c). Hors lot. |

Scénarios demandés, interrupteurs allumés dans la base de test seulement :

| Scénario | Où | Résultat |
| --- | --- | --- |
| prise puis contact | 28, 29 (a) | OK |
| essai puis prolongation | 28, 29 (c) | OK |
| délai dépassé | 27 (d), 29 (b), (h4) | OK |
| offre en pause | 29 (e), (e2) | OK |
| attribution forcée par l'équipe | essai non versé (option prise, puis attribution au même apporteur, puis à un autre) | à un autre : refus clair « Un autre apporteur suit cette demande jusqu'au … » ; au même : écrite, journal de la fiche à jour, **mais défauts 5 et 5 bis** |
| déclaration par un autre pendant l'option | 29 (k), ajouté | OK avec #4204 (sur la tête relue, la demande serait restée « à appeler » : point 1, prouvé par le test unitaire rouge) |
| mobile 360 px et clavier seul | 28 (360 px), 29 (h5), 27 (i) | OK |

Non joué : 29 (k) contre une construction SANS le correctif (une construction de plus) ; la preuve rouge/vert du point 1
est faite par le test unitaire. Le scénario d'attribution n'est pas versé (il constate des défauts non corrigés).

## D. Œil novice

- Espace apporteur : un seul bouton plein par carte (vérifié par les parcours), aucun mot technique (vérifié par
  `sansMotTechnique`), un bandeau après chaque geste. Écart : défaut 5 (« Axion-IA.com s'en occupe » alors que
  l'e-mail dit le contraire), c'est la seule promesse fausse trouvée.
- Console, examen : le formulaire dit ce que « Ne pas retenir » fait, montre « Ce que l'apporteur lira », met le
  focus sur le résultat. Mots du métier (présentation, commission) attendus pour l'équipe.
- Console, attribution : après l'envoi, la section disparaît et la ligne « Attribuée par affectation le … » apparaît
  au journal : le résultat se voit, mais sans message de confirmation à l'endroit du clic (mineur).
- Console, demande close par un autre : avant #4204, « demande rendue à l'équipe », faux ; corrigé.
