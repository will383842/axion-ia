# Verdict — PR #4187 (relecture, angle « données et argent »)

- Tête relue : `732d62e11dbb8d33b4cb6e24552c893ff177c92a` (branche `claude/reception-controles`)
- **Verdict : BON** — aucun défaut bloquant. Trois remarques de gravité faible, non bloquantes.

## 1. Effet immédiat, sans interrupteur : qui ne reçoit plus les coordonnées

Le contrôle s'applique dès la mise en ligne (`enregistrer.ts:188-205`, `decision.ts:59-66`), pour tous les régimes.
`collaborateurSollicitable` (`src/server/reviews/collaborateur-actif.ts:18-34`) lu en entier : refuse si dossier
introuvable, `statut ≠ signe`, `resilieAt` ou `effaceLe` renseigné, ou retrait du réseau non remis ; table de retrait absente
= « personne n'est retiré ».

Demandes qui donnaient hier les coordonnées et ne les donnent plus :

| Cas                                                                         | Motif écrit                  | Commentaire                                                                                                               |
| --------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Résiliation ayant pris effet (`statut = resilie`), page encore en ligne     | `non_envoye_dossier_inactif` | Voulu. La page est retirée à la prise d'effet (`resiliation.ts:352`) ou au rattrapage quotidien : fenêtre courte.         |
| Dossier neutralisé (`effaceLe`) avec page encore en ligne                   | `non_envoye_dossier_inactif` | Voulu.                                                                                                                    |
| Dossier jamais contresigné (`a_verifier`, `a_completer`…) avec page publiée | `non_envoye_dossier_inactif` | Voulu (pas de contrat conclu). Cas théorique : l'invitation à la page exige `signe` (`page-equipe-eligibilite.ts:53-60`). |
| Dossier introuvable derrière `apporteurReseauId`                            | `non_envoye_dossier_inactif` | Voulu.                                                                                                                    |
| Même SIREN que le collaborateur                                             | `non_envoye_meme_entreprise` | Voulu.                                                                                                                    |
| Lecture du dossier ou du SIREN en échec                                     | `non_envoye_erreur`          | Échec fermé (voulu).                                                                                                      |
| Retrait du réseau non remis                                                 | `non_envoye_dossier_inactif` | Pas de changement réel : `envoyer()` bloquait déjà ; seul le motif devient lisible.                                       |

Cas **non coupés**, vérifiés :

- **Collaborateur au dossier normal et signé** : `dossierActif = true`, `memeEntreprise = false` → parcours inchangé (cas témoin
  unitaire et Postgres).
- **Préavis de résiliation** : le statut reste `signe` et `resilieAt` reste vide jusqu'à la prise d'effet
  (`resiliation.ts:78-82` et `296-303`) → non coupé. Bon point : le collaborateur peut encore présenter des entreprises pendant
  le préavis.
- **Page du fondateur** : n'atteint jamais `enregistrerDemandePage`, avec ou sans `apporteurReseauId`. `resoudreFicheEquipe`
  rend `{ type: "williams" }` (`src/lib/equipe/collaborateurs.ts:209`), refusé par `actions-equipe.ts:31` ; la lecture du
  membre exige en plus `category: "apporteur"` et `apporteurReseauId` non nul (`actions-equipe.ts:46-55`).
- **Page provisoire** : `non_envoye_page_provisoire` reste prioritaire (`decision.ts:57-58`), comme avant.
- **Interrupteur d'information éteint** : son motif reste le premier (test dédié).

## 2. Lecture en échec = fermé, demande écrite, reprise par l'équipe

`controlesDossier` (`enregistrer.ts:78-97`) ne lève jamais : son `catch` rend `null` pour les deux champs, qui donnent
`non_envoye_erreur` (`decision.ts:61-62`). La ligne est écrite (`enregistrer.ts:244`), puis `informer()` voit un motif
`non_envoye_*` et appelle `reprendreSansFenetre` (`enregistrer.ts:110-117`). Aucun job ne relance plus tard l'envoi d'une ligne
`non_envoye_erreur` (seul appelant d'`informerCollaborateur` : `enregistrer.ts:120`).

## 3. Argent : ni offre, ni garde, ni prise en charge, ni commission

- `avenantPageId` n'est posé que si `avecCoordonnees` (`enregistrer.ts:221`) ; aucun régime n'est écrit (`232` exige
  `avec_coordonnees`, `212` exige `sans_coordonnees_sans_siret`) ; `poserGarde` n'est appelé que pour `avec_coordonnees`
  (`271-284`).
- Fenêtre de déclaration depuis l'espace : exige `informe = avec_coordonnees`, `avenantPageId` et `transmiseAt`
  (`src/features/apporteurs-reseau/fenetre-page.ts:162-169`) → aucune déclaration ni présentation rattachée à ces lignes.
- Examen de commission et offre acceptée lisent le régime (`examen-commission.ts:84-86`, `offre-acceptee.ts:34-37`) : jamais
  posé ici.
- Comparaison SIREN : `memeEntrepriseQueLApporteur` (`option-appel.ts:150-157`) rend faux si l'une des deux valeurs est vide
  après `trim` ; la colonne du dossier est `Char(9)` et le SIRET du client passe par `siretNet`/`siretValide` avant
  `slice(0, 9)` : pas d'espace interne possible. Testé (« SIREN du dossier vide », « sans SIRET »).

## 4. Lecteurs de `informe`

| Lecteur                                                                                                               | Traitement des nouveaux motifs               |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Console, état de l'e-mail (`console.ts:130-137`, `148`)                                                               | libellés ajoutés                             |
| File d'appels, cause (`file-appels.ts:167-170`) ; lecture sans filtre sur le motif (`329-331`)                        | ajoutés ; la demande apparaît bien           |
| File de rappel, alertes de reprise, compteurs de navigation                                                           | n'interprètent pas le motif (champ recopié)  |
| Espace du collaborateur (`demandes/lecture.ts:177`, `236`, `308`), actions de l'espace (`actions.ts:66`, `90`, `138`) | filtrent sur `avec_coordonnees` → invisibles |
| Export d'accès (`acces-collaborateur.ts:88`, `104`)                                                                   | `avec_coordonnees` seulement → invisibles    |
| Accusé client (`accuse-contact.ts:128-140`)                                                                           | `transmiseAt` nul → texte neutre             |
| Statistiques                                                                                                          | aucun regroupement par motif                 |

Colonne `VarChar(40)` : les deux nouvelles valeurs (26 et 26 caractères) tiennent ; pas de migration.

## 5. Régime d'appel et garde déjà dans `main`

Les nouveaux contrôles passent **avant** la conversion « sans SIRET → appel » (`enregistrer.ts:212`) et avant la lecture du
régime (`232`) : un dossier inactif ou la même entreprise ne deviennent jamais `appel_v4` ni `garde`. Avant, un dossier inactif
sous régime d'appel retombait sur l'ancien régime avec coordonnées : corrigé. Le contrôle du même SIREN dans `poserAppel` reste
en place (redondant, sans conflit). Aucun contrat application ↔ worker ne change.

## Remarques (gravité faible, non bloquantes)

1. **Promesse affichée au client** — `src/server/equipe/demandes/promesse.ts:15-35` ne lit ni l'état du dossier ni le SIREN.
   Scénario : un client donne le SIRET de l'entreprise du collaborateur lui-même ; la page « Écrire à » a annoncé que le
   collaborateur le recontacterait, il ne reçoit rien. La phrase garde « Sinon, l'équipe Axion-IA.com vous rappelle » et
   l'écran de succès est neutre ; l'équipe reprend la demande. Correctif possible plus tard : lire `collaborateurSollicitable`
   dans `promesseInformation` (le SIREN ne se connaît pas avant l'envoi).
2. **Libellé** — `console.ts:135` et `file-appels.ts:167-168` disent « dossier plus actif » aussi pour un dossier jamais
   contresigné. Cas théorique (voir § 1). Correctif : « dossier non actif ».
3. **Reprise dépendante d'un interrupteur** — `reprendreSansFenetre` ne fait rien si `equipe.fenetre_rappel` est éteint
   (`fenetre.ts:81`). Comportement antérieur, commun à tous les motifs `non_envoye_*` : la demande reste visible dans la file
   d'appels et la console. Pas une régression.

Note : `collaborateurSollicitable` ne regarde pas `refuseAt`, contrairement au contrôle de `appel-gestes.ts:233`. Hors du
périmètre de la PR (elle réutilise la règle existante) ; à garder en tête si cette règle devient la référence de réception.

## Tests lancés (résultats réels, sur la tête relue)

- `vitest run` sur `reception-controles`, `decision`, `console`, `file-appels`, `enregistrer`, `enregistrer-appel`,
  `page-provisoire-routage`, `parcours-sans-ma-page` : **8 fichiers, 133 tests passés**.
- Mutation : gardes `dossierActif === false` et `memeEntreprise === true` neutralisées dans `decision.ts` → **6 tests
  rouges** (`reception-controles` ×5, `decision` ×1) ; garde remise, retour au vert.
- Non rejoués : intégration Postgres et e2e (pas de base ni de serveur dans cette relecture).
