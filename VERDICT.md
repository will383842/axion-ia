# Verdict de relecture : PR #4096 (lot 8, RGPD du journal des appels)

**BON AVEC RÉSERVES** (une réserve de test, deux points à trancher ; aucune correction de code bloquante)

## Tête relue

`243d8b291af72aff288555f8c1b621f3c71221dc` (branche `claude/rgpd-journal-appels`, brouillon), tête complète lue, conforme à la tête attendue
(`gh api repos/will383842/axion-ia/pulls/4096`). Fusion de `main` : parent 2 = `8e7b23e184`. `origin/main` a depuis avancé
(`f1f4846a01`) : la PR n'est donc pas à jour de main, sans conséquence pour ce verdict. La PR n'a pas été modifiée.

## Contrôles demandés

| #   | Contrôle                                                                           | Résultat                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a   | `git diff origin/main HEAD -- prisma`                                              | **vide** (0 ligne). Aucun fichier `prisma/` dans la PR.                                                                                                                                                                                                                                                                                                                                                   |
| b   | La fusion de main n'a perdu aucun code ni test                                     | **OK**. `git merge-tree` des deux parents : un seul conflit, `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts`, résolu en gardant les deux côtés. `git diff 8e7b23e184 HEAD` = exactement les 21 fichiers de la PR, aucun supprimé. `git diff eafbcb3b6d HEAD` : aucun fichier de la PR modifié ni supprimé par la fusion. Aucune « evil merge » (`diff-tree --cc` : ce seul fichier). |
| c   | Neutralisation AVANT l'anonymisation, panne sans état à moitié fait                | **OK**. `src/lib/rgpd-erase.ts:105-122` : lecture des fiches, lecture des demandes (par fiche ET par empreinte d'affectation), neutralisation, mise à l'écart, PUIS `submission.updateMany`. Une panne remonte avant l'anonymisation : la procédure se rejoue (étapes idempotentes). Mutations M1, M9, M10 tuées. Réserve de test sur la lecture : voir C1.                                               |
| d   | Aucune suppression ni purge automatique                                            | **OK**. Que des `updateMany` mettant `note`, `personne_jointe`, `controle_motif` à NULL (`rgpd-erase.ts:225`) ; la ligne reste. Appelants : seulement `eraseSubmissionsForEmail` et `eraseReseauApporteurForEmail`. Test d'architecture « ne se suppriment pas » : mutation M11 (`deleteMany` ajouté) tuée.                                                                                                |
| e   | Export : pas d'autre apporteur, pas de tiers, déchiffre seulement ce qui est dû    | **OK sous deux points à trancher (C2, C3)**. Export apporteur : `where: { apporteurId: a.id, saisiPar: null }` (`rgpd-reseau-apporteur.ts:343`), client et personne jointe rendus par constantes de masque, jamais lus. Export client : filtre `regime: "appel"`, aucune colonne apporteur, `saisi_par`, `auteur`, `controle_*` dans la sélection. M2 à M5, M13 à M15 tuées.                                |
| f   | Aucun texte en clair de personne_jointe, note, controle_motif en base/journaux/traces | **OK**. Aucun `console`, logger ni Sentry ajouté dans `src` (le seul `captureException` du diff est un mock de test). Écriture : seul module `parole-appel.ts` (borne puis `chiffrerParole`, qui lève sans clé). Aucun écrivain du journal n'existe encore dans la PR ; l'export déchiffre en mémoire seulement.                                                                                           |
| g   | Aucune notice légale publiée, aucun interrupteur allumé                            | **OK**. `src/server/equipe/interrupteurs.ts` hors du diff relatif à main ; aucun `.env`, flag, page publique ou mention légale touchés. Seul document : `docs/rgpd/demandes-garde.md` (interne).                                                                                                                                                                                                          |
| h   | Exceptions retirées des tests de concordance, à juste titre                        | **OK**. Les trois retraits (`EXCEPTIONS_EFFACEMENT_DOSSIER`, `EXCLUSIONS_EXPORT_DOSSIER`, `TABLES_SANS_ECRIVAIN` du test) correspondent à un export (`export-client.ts`, `rgpd-reseau-apporteur.ts`) et une mutation (`rgpd-erase.ts`) réels. Le test ajouté vérifie lecture client, lecture apporteur, mutation, absence de déclaration en exception et absence de `delete`.                              |

## Réserves de la relecture Opus (`verdict/4096-opus`) : toutes levées

| Réserve | État   | Preuve                                                                                                                                                                                                  |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1      | levée  | `rgpd-erase.ts:105-122` : neutralisation avant `submission.updateMany`. Test d'ordre et test « neutralisation en échec : fiches non anonymisées ». Mutation M1 (déplacée après) : 7 échecs.            |
| R2      | levée  | `lireDemandesDesFiches` (`rgpd-erase.ts:166`) lit les identifiants une fois, par fiche et par empreinte d'affectation. M9 (empreinte retirée) tuée.                                                   |
| R3      | levée  | `rgpd-reseau-apporteur.ts:590` : `dechiffrerParoleOuNull`. M14 tuée.                                                                                                                                   |
| R4      | levée pour les deux tests demandés | cas P2021/P2022/autre panne pour la mise à l'écart (M8 tuée) et panne sans code pour l'export apporteur (M13 tuée). Voir C1 pour un trou voisin.                                       |
| R5      | levée  | `campagneExcluePar: null` ; test dédié ; M10 tuée.                                                                                                                                                     |
| R6      | levée  | filtre `saisiPar: null` à l'export apporteur, règle écrite dans `docs/rgpd/demandes-garde.md` ; M4 tuée.                                                                                              |

## Constats

### C1. Un trou de test : la panne de LECTURE des demandes n'est pas gardée (mutation M7 survivante)

`src/lib/rgpd-erase.ts:166-190` (`lireDemandesDesFiches`). Le code est correct : il n'avale que P2021/P2022. Mais aucun test ne le prouve.
Preuve : remplacer le `catch` par `return []` (toute panne avalée) laisse les 7 fichiers de test verts. Conséquence si le code régressait : une
panne de base à cet endroit donnerait une liste vide, la neutralisation serait sautée, et l'anonymisation couperait ensuite le chemin vers le journal :
exactement l'état à moitié fait que R1 voulait exclure.
Correctif : dans `rgpd-erase-journal-appels.spec.ts`, un cas où `teamMemberDemande.findMany` rejette P2021, P2022 (l'effacement aboutit, aucune
écriture dans le journal) puis une panne sans code (la fonction rejette, `submission.updateMany` n'est pas appelé). Non bloquant : le code est juste.

### C2. Export client : notes écrites par l'équipe (à trancher avant le premier écrivain)

`src/server/equipe/demandes/export-client.ts:134-139` déchiffre `note` et `personneJointe` de TOUTES les lignes d'une demande, y compris une ligne
saisie par l'équipe (`saisi_par` rempli). Pour l'export apporteur la règle « note d'équipe jamais rendue » est écrite et testée ; pour l'export client
elle ne l'est pas. Une note d'équipe est possiblement une note interne (art. 15.4). Aucun écrivain n'existe encore : décision à prendre et à écrire dans
`docs/rgpd/demandes-garde.md`. Correctif si la note d'équipe est interne : `where: { demandeId: { in: … }, saisiPar: null }` ou ne pas sélectionner `note`
quand `saisiPar` est rempli.

### C3. Export client : « personne jointe » restituée comme donnée du client

`export-client.ts:138`. La personne jointe peut être un tiers (un collègue au bout du fil). L'export apporteur la masque comme donnée d'un tiers ; l'export
client la restitue comme « SA donnée ». À trancher avec le délégué à la protection des données : masquer, ou ne rendre que si la personne jointe est la personne
elle-même (règle que le futur écrivain devra pouvoir exprimer). Non bloquant tant que rien n'écrit.

### C4. Observation (non bloquante) : couverture de l'export client

`exporterAppelsPour` ne reçoit que les identifiants de fiches : une demande atteinte seulement par l'empreinte d'affectation ou par la présentation n'est
pas exportée, alors que l'effacement, lui, l'atteint (R2). Écart d'art. 15 vers le bas, cohérent avec les autres exports du dépôt ; à reprendre avec le
premier écrivain.

## Résultats bruts

- `prisma generate` puis `tsc --noEmit -p .` : sortie 0, aucune erreur (4 min 45 s).
- `vitest run` sur les 14 fichiers de test du diff : 14 fichiers, 133 tests, tous verts.
- Tests liés (125 fichiers important les modules touchés : effacement, export client, export apporteur, route d'export, dossier client, parole) :
  123 fichiers, 1264 tests verts, 1 « todo ». Note : `vitest related` n'a pas abouti (plus de 15 min sans sortie, arrêté) ; remplacé par la liste d'imports.
- Mutations (16 jouées sur la tête, 7 fichiers de test visés, arbre remis à l'état après chacune) : **15 tuées, 1 survivante (M7)**.

| Mutation                                                                  | Issue    |
| ------------------------------------------------------------------------- | -------- |
| M1 neutralisation après l'anonymisation                                   | tuée     |
| M2 filtre `regime: "appel"` retiré (export client)                        | tuée     |
| M3 `controleMotif` lu par l'export client                                 | tuée     |
| M4 `saisiPar: null` retiré (export apporteur)                             | tuée     |
| M5 filtre `apporteurId` retiré (export apporteur)                         | tuée     |
| M6 `controleMotif` retiré de la neutralisation                            | tuée     |
| M7 lecture des demandes : toute panne avalée                              | **survit** |
| M8 mise à l'écart : toute panne avalée                                    | tuée     |
| M9 empreinte d'affectation retirée de la lecture des demandes             | tuée     |
| M10 `campagneExcluePar` non remis à NULL                                  | tuée     |
| M11 `deleteMany` du journal ajouté                                        | tuée     |
| M12 effacement apporteur sans filtre `apporteurId`                        | tuée     |
| M13 export apporteur : toute panne avalée                                 | tuée     |
| M14 note de l'apporteur rendue non déchiffrée                             | tuée     |
| M15 personne jointe rendue non déchiffrée (client)                        | tuée     |
| M16 borne de longueur retirée                                             | tuée     |

## Conclusion

Le lot tient sa promesse : aucune migration, aucune suppression, neutralisation avant anonymisation, rejouable, exports cloisonnés, aucun texte en clair,
aucun interrupteur ni notice. Les six réserves d'Opus sont levées. Restent : C1 (test court, à ajouter dans la PR), C2 et C3 (décisions à écrire avant
qu'un écrivain du journal soit fusionné).
