# Verdict — parcours de l'avenant n° 2 (contrat 2.11), éteint

**Verdict : BON AVEC RÉSERVES.** Le parcours est en place et éteint. Pour qu'il produise un effet, il faut encore trois décisions, listées en fin de document (« Écarts et réserves », points 1 à 3).

## Têtes relues

| PR                                                             | Branche                          | Tête                                                                                                    |
| -------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| #4202 — feat(db): plusieurs avenants enregistrés par apporteur | `claude/avenants-index-en-cours` | `4ffbd3f367` (relue) ; tête actuelle `e673e38fc6` = fusion de `main` faite par le propriétaire du dépôt |
| #4205 — feat(apporteurs): parcours de l'avenant n° 2, éteint   | `claude/avenant-2-11-parcours`   | `b4a6cf6a4f`                                                                                            |

La PR #4205 est en brouillon. La PR #4202 a été ouverte en brouillon ; le propriétaire du dépôt l'a lui-même passée en « prête » et a activé la fusion automatique (2026-12-20, 00:00 UTC), puis y a fusionné `main`. Ce ne sont pas des gestes de cette session. Le contenu relu de la migration est celui de `4ffbd3f367` ; la fusion de `main` n'y touche pas. Aucun interrupteur n'est allumé, aucun e-mail n'est parti.

La PR 2 part de `claude/contrat-2-11-corrections` (deux commits de texte, sans PR à ce jour). Elle contient la PR 1, fusionnée par `git merge`. Sa base sur GitHub est `main`, donc son diff montre aussi ces deux commits de texte et la migration.

## Plan suivi

1. **PR 1 (migration seule).** Deux nouveaux index uniques partiels sont créés avant le retrait de l'ancien :
   - une seule ligne « en cours » (`propose`, `accepte`) par apporteur ;
   - une seule ligne `enregistre` par apporteur et par version cible.

   S'y ajoutent un retour arrière qui recrée d'abord l'ancien index, le commentaire du schéma, un test de forme et un test Postgres. Le code actuel se comporte à l'identique.

2. **Cible par apporteur** (`avenant/cible.ts`, module pur). La version en vigueur est celle du dernier avenant enregistré dont la date d'effet est atteinte, sinon la version signée. On en déduit l'avenant à proposer : n° 1, n° 2 ou rien.
3. **Tout est derrière `contrat2_11Actif()`.** Ce test est lu dans un module léger (`interrupteur-contrat-2-11.ts`) et ré-exporté par `contrat-v2-11.ts`. Éteint, chaque chemin garde sa requête et son rendu d'avant.
4. Couches touchées, dans l'ordre : dépôt, console, acceptation, pièces, écran de l'espace, « Mes documents », fiche et liste de la console, e-mails, règles d'attribution.
5. Tests unitaires, de composant et Postgres réel, puis gardes de CI et essais de mutation.

## Ce qui est fait (point par point de la tâche)

1. **Éteint = identique.**
   - Chaque nouveauté est derrière `contrat2_11Actif()`.
   - Les suites existantes passent sans modification, sauf deux gardes mises à jour selon leur procédure (imports de `regle-attribution.ts`, annonces de pièces).
   - Tests « éteint » explicites :
     - `console-2-11.spec.ts` : même proposition 2.8, charge d'e-mail sans `versionCible`, aucune lecture des avenants enregistrés, pas de champ `aProposer` ;
     - `acceptation-2-11.spec.ts` : une ligne 2.11 n'est ni acceptée ni refusée ;
     - `page-2-11.spec.tsx` : l'écran affiche « pas encore prête » ;
     - `AcceptationAvenant-2-11.spec.tsx` : sans `cases`, l'écran d'avant ;
     - `apporteur-avenant-2-11.spec.tsx` : HTML de l'e-mail identique sans `versionCible`.
2. **Cible.**
   - `VERSION_AVENANT_CIBLE` n'est pas modifiée.
   - 2.6 → n° 1. 2.8 ou 2.9, y compris 2.6 passé en 2.8 par le n° 1 → n° 2 (allumé seulement). 2.10 et 2.11 → rien.
   - La `versionDepart` écrite est la version en vigueur.
   - Tests : `cible.spec.ts`, `console-2-11.spec.ts` et le test Postgres.
3. **Lectures.**
   - `avenantActif` (allumé) rend la ligne en cours d'abord, sinon le dernier avenant enregistré (plus grand `numero`).
   - « Mes documents » (`VueDocuments`) liste **tous** les avenants acceptés ou enregistrés, chacun avec son PDF et son contrat. « Votre contrat en vigueur » n'apparaît que sur le dernier.
   - L'espace V10 (`VueMonCompteV10`) garde la même apparence ; seuls changent la ligne lue et, pour le n° 2, le libellé et le nom de fichier.
   - Accueil et accueil V10 : déjà bons, ils lisent la ligne de plus grand `numero`, qui est toujours la ligne en cours. Pas de changement.
4. **Remplissage et empreintes.**
   - Le texte est rempli par `remplirTexteAvenant2_11` (`remplirAvenantAccepte` choisit selon `versionCible`).
   - Les empreintes de l'avenant et du contrat 2.11 sont écrites à la proposition, comme pour la 2.8, puis vérifiées à l'acceptation. Si elles ne correspondent plus, l'apporteur voit le refus clair « texte mis à jour ».
5. **Cases.**
   - Trois cases obligatoires et une quatrième facultative, jamais cochée d'avance. Ne pas la cocher ne change rien à l'avenant.
   - La preuve contient `cases` et `casesDetail` : chaque case avec son libellé exact, sa valeur et son caractère obligatoire, plus l'IP hachée et le navigateur.
   - Le contrôle est refait côté serveur.
   - Double clic et deux onglets n'ont aucun double effet : écriture conditionnée au statut, prouvé sur Postgres avec 3 acceptations simultanées → 1 ligne.
6. **Écran.**
   - Ordre affiché : résumé (`resume-changements.ts`, y compris les points « moins favorable »), avenant rempli au nom de l'apporteur, contrat 2.11 complet, puis les cases.
   - Un seul bouton principal. Le résultat s'affiche après le clic, avec un message « Envoi de votre réponse… » pendant l'envoi. Le refus reste possible sans conséquence.
   - Les cases sont dans un `fieldset` avec une légende. « Empreinte SHA-256 » est remplacé par « Code qui identifie ce texte » pour le n° 2.
   - Mise en page 360 px reprise de l'écran du n° 1, inchangée.
7. **Pièces.**
   - Clés R2 distinctes du n° 1 : `avenant-2.11-…` et `contrat-2.11-…`. La preuve était déjà propre à chaque ligne.
   - Noms de fichiers distincts : `Avenant-2-contrat-apporteur-Axion-IA.pdf`, `Contrat-apporteur-Axion-IA-version-2.11.pdf`, `Preuve-acceptation-avenant-2-Axion-IA.pdf`.
   - Le contrat 2.11 est posé au clic et joint à l'e-mail d'enregistrement. Aucune pièce du n° 1 n'est écrasée (test Postgres).
   - La route de la console accepte `?ligne=` (allumé seulement).
8. **Effet.**
   - `modeDeValidation` (rendez-vous réservé) et `regleDe` reconnaissaient déjà un avenant 2.11 enregistré par sa date de **réservation**.
   - Mais leur verrou exigeait `CONTRAT_VERSION` ≥ 2.11, et cette constante vaut « 2.8 » : la règle n'aurait jamais joué. Le verrou accepte désormais aussi `contrat2_11Actif()`.
   - `effet-avenant-2-11.spec.ts` prouve :
     - réservé à partir de l'effet → réservation ; réservé avant → tenu ;
     - n° 1 seul → tenu ;
     - interrupteur éteint → tenu ;
     - grille v2 ou v3 inchangée avant et après le n° 2 ;
     - taux, part de parrainage et montant d'une même commande identiques.
   - `regles-dossier.ts` n'a pas eu à changer : il porte les cases de la **signature** (`estDepuis2_11`, `texteAcceptation`), pas la règle de validation.
9. **Console.**
   - Même bloc qu'avant. Le n° 2 n'est proposé qu'aux éligibles.
   - « Proposer à tous » s'affiche en **un bloc par avenant**. Le numéro est obligatoire et recontrôlé au clic : un apporteur passé à l'autre avenant n'est pas écrit.
   - Messages, e-mails (`versionCible` dans la charge) et libellés de la fiche portent le bon numéro et la bonne version.
   - Rien ne part sans clic (aperçu et double confirmation inchangés).
10. **Nouveau signataire.** Voir « Écarts et réserves », point 4.

## Tests réellement lancés (résultats)

- **PR 1.**
  - `tests/unit/ci/apporteurs-avenants-index-en-cours-migration.spec.ts` : vert.
  - `tests/integration/apporteurs/avenants-index-postgres.spec.ts` sur Postgres 16 : 7/7.
  - `prisma migrate deploy` sur base neuve, migration rejouée.
  - `rollback.sql` essayé dans les deux cas : échec net avec deux avenants enregistrés, succès sinon.
  - `tests/unit/ci` en entier : 247 fichiers verts, 1 sauté.
- **PR 2, nouveaux tests.**

  | Fichier                                                                                                                                             | Résultat                                   |
  | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
  | `cible.spec.ts`                                                                                                                                     | 11/11                                      |
  | `acceptation-2-11.spec.ts`                                                                                                                          | 13/13                                      |
  | `console-2-11.spec.ts`                                                                                                                              | 14/14                                      |
  | `effet-avenant-2-11.spec.ts`                                                                                                                        | 9/9                                        |
  | `AcceptationAvenant-2-11.spec.tsx`                                                                                                                  | 5/5                                        |
  | `page-2-11.spec.tsx`                                                                                                                                | 3/3                                        |
  | `apporteur-avenant-2-11.spec.tsx`                                                                                                                   | 3/3 (20/20 avec la suite e-mail d'avenant) |
  | `tests/integration/apporteurs/avenant-2-11-parcours-postgres.spec.ts` (Postgres réel : 2.6 → 2.8 → 2.11, acceptation concurrente, deux enregistrés) | 4/4                                        |

- **Suites existantes.**
  - `src/features/apporteurs-reseau` en entier : 539 fichiers, 7 034 tests. Trois gardes et trois fichiers rougissaient. Après correction, les 6 fichiers sont verts, ainsi que tout `avenant/` (24 fichiers, 358 tests).
  - `src/app/apporteur`, `src/components/admin/apporteurs` et la console apporteurs : 292 fichiers, 3 570 tests. Un fichier a cassé (import lourd) ; il est corrigé et repassé vert, avec `documents` et `_vues` (31 fichiers, 426 tests).
  - `src/lib/email/templates` : 105 fichiers, 5 935 tests, verts.
- **Gardes de fin.**
  - `tests/unit/ci` en entier, avec `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts` et `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : 251 fichiers verts, 1 sauté, 2 294 tests.
- **Typage, ESLint et Prettier** sur les fichiers touchés : propres.
- **Mutations.** Chaque garde a été retirée une fois, son test a rougi, puis elle a été remise :

  | Garde retirée                                       | Tests en échec |
  | --------------------------------------------------- | -------------- |
  | Quatrième case exigée                               | 8              |
  | Base 2.11 retirée de la règle de la réservation     | 3              |
  | Numéro non recontrôlé à « Proposer à tous »         | 1              |
  | Empreinte du contrat 2.11 non vérifiée              | 1              |
  | Ligne 2.11 acceptée interrupteur éteint             | 1              |
  | Version signée lue au lieu de la version en vigueur | 9              |
  | Index « en cours » supprimé en base                 | 2              |

- **Poids de la page d'avenant : mesure indicative seulement, la CI fait foi.**
  - Mesuré par `next build --experimental-build-mode compile` puis `pnpm bundle:apporteur`.
  - Dans ce mode, **toutes** les pages de l'espace et des pages d'équipe dépassent leur plafond d'environ 20 à 24 Ko, y compris celles que la PR ne touche pas. La mesure n'est donc pas comparable au plafond.
  - En relatif, la page `/avenant` pèse 156,8 Ko contre 156,5 Ko pour les pages les plus légères de l'espace (`challenge`, `commissions`), dont la mesure CI est de 132,7 Ko. Cela laisse estimer environ 133 Ko, sous le plafond de 137,7 Ko.

## Ce qui n'est pas testé

- Aucun test de bout en bout (Playwright) du parcours, ni de lecture à 360 px dans un vrai navigateur. Le lecteur d'écran est couvert seulement par le `fieldset` et sa légende, vérifiés en test de composant.
- Le rendu réel des PDF du n° 2 (avenant, contrat 2.11, preuve) et R2 : ils sont remplacés dans les tests. La preuve PDF du n° 2 affiche les quatre cases (cochée ou non) mais n'a pas de test de rendu.
- L'enregistrement en console d'un n° 2 avec ses trois pièces jointes (`piecesDeLAvenantEnregistre`) : la logique est partagée avec le n° 1 et seuls la version, la clé et les noms changent. Les tests existants des pièces passent, mais il n'y a pas de test dédié au n° 2.
- La fiche de la console (`BlocAvenant` allumé) et la liste « Proposer à tous » à deux blocs n'ont pas de test de rendu. Les règles sont testées côté serveur.
- Le worker réel (BullMQ) avec une charge `versionCible`.

## Ordre de mise en service

1. **PR #4202 seule** (migration), sur ordre, une migration à la fois. Le code en ligne ne change pas de comportement.
2. **PR #4205**, site **et** worker en ligne sur un commit qui la contient.
   - Le worker doit savoir lire `versionCible` avant le premier e-mail d'un n° 2.
   - Il n'y a pas de nouveau nom de gabarit, donc `gabaritRepli` ne protège pas ce cas : un worker antérieur écrirait « 2.8 » dans l'e-mail d'un n° 2.
3. **Notice publique** des personnes présentées mise à jour (« trois ans à compter de »). Aujourd'hui `noticePorteTroisAns()` rend **faux** : `contrat2_11Actif()` resterait éteint même avec la variable posée.
4. **`APPORTEURS_CONTRAT_2_11=true` sur le site ET le worker**, dans cet ordre ou ensemble. Le n° 2 devient proposable dans la console, rien ne part sans clic.
5. Pour que la validation au rendez-vous réservé s'applique aux avenants n° 2 enregistrés : **`APPORTEURS_RESERVATION_SUFFIT=true`**, déjà prévu par le lot 5b, avec `APPORTEURS_VALIDATION_RDV` allumé.

## Écarts et réserves

1. **Verrou de la règle de la réservation.** Il accepte maintenant `contrat2_11Actif()` en plus de `CONTRAT_VERSION` ≥ 2.11. Sans ce changement, un avenant n° 2 enregistré n'aurait jamais validé un rendez-vous par la réservation, puisque `CONTRAT_VERSION` vaut « 2.8 ». C'est une décision de fond, à confirmer.
   - Effet de bord : avec les deux interrupteurs allumés, `regleDe` rend aussi « reservation » pour une nouvelle déclaration d'un apporteur dont le n° 2 est en vigueur, ce qui est voulu.
   - La garde d'imports de `regle-attribution.ts` est élargie à `./interrupteur-contrat-2-11`, une lecture d'interrupteur seulement.
2. **L'interrupteur ne s'allume pas aujourd'hui.** La notice publique n'annonce pas encore « trois ans » (voir l'ordre de mise en service, point 3).
3. **E-mails : sens app → worker.** Un worker antérieur à #4205 rendrait « version 2.8 » pour un n° 2, sans erreur. L'interrupteur ne doit être allumé qu'une fois le worker à jour.
4. **Nouveau signataire (point 10).** Tant que l'interrupteur est éteint, rien ne change. Allumé, le code ne change rien non plus pour une première signature :
   - `CONTRAT_VERSION_EN_SERVICE` reste « 2.9 » et `gabaritContrat2_11` n'est branché à aucun chemin de signature ;
   - un nouveau signataire signe donc la **2.9**, puis devient aussitôt **éligible à l'avenant n° 2** dans la console, qu'on peut lui proposer.

   Rien n'est activé ici. Faire signer directement la 2.11 est un lot à part, à décider.

5. **Contrat 2.10.** Les signataires 2.10 ne reçoivent aucun avenant (`VERSIONS_SIGNEES_AVENANT_2_11` = 2.8 et 2.9, verrouillé par le texte : « réservé aux apporteurs liés par la version 2.8 ou 2.9 »). À confirmer si des contrats 2.10 existent.
6. **Quatrième case.** Sa valeur n'est rangée que dans la preuve de l'avenant. Rien ne la relie au mécanisme « ma page à mon prénom » de l'article 22 ter (qui lit son propre accord). À brancher si elle doit produire un effet.
7. **Libellé de la fiche.** La ligne « Contrat 2.6 → 2.8 (avenant du …) » ne lit que la **dernière** ligne. Avec un n° 1 enregistré et un n° 2 proposé, elle affiche « Contrat 2.6 » sans mention du n° 1. Défaut d'affichage mineur, sans effet sur les règles.
8. **Texte rempli à l'écran.** Le texte de l'avenant n° 2 est montré rempli avec la date du jour comme date d'acceptation. Le texte figé dans la preuve porte la date du clic : il peut différer si la page est ouverte un jour et acceptée le lendemain. L'empreinte vérifiée reste celle du modèle, comme pour le n° 1.
9. **Conflit attendu avec #4203** (`claude/appel-avenant`). Les deux PR touchent `apporteur-avenant.tsx` (interface `Payload`, champs ajoutés au même endroit) et `regle-attribution.ts` (zones distinctes). À résoudre à la fusion.
10. **Aucun texte validé n'a changé.** `TEXTE_AVENANT_2_11`, `CONTRAT_V2_11_MARKDOWN`, les libellés `CASES_AVENANT_2_11` et les textes 2.8 sont intacts ; le module de l'interrupteur a été déplacé sans toucher au texte.
    - Remarque sur le texte, sans modification : l'article 5 dit « vous cochez trois cases distinctes, et une quatrième si vous le souhaitez ». Il est cohérent avec l'écran.
