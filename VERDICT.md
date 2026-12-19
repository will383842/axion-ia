BON AVEC RÉSERVES

# Verdict Sonnet · PR #4091 « Autofactures : régime lu sur la pièce »

**Tête relue : `f012d3fe91`** (relecteur Sonnet, angle exactitude et régressions). Aucun conflit avec `origin/main` (`git merge-tree` propre).

## Contrôles lancés sur la tête

| Contrôle                          | Résultat                      |
| --------------------------------- | ----------------------------- |
| `tsc --noEmit` (13 Go)            | OK (code 0)                   |
| ESLint + 4 fichiers touchés       | OK                            |
| `vitest related` (facturation.ts) | 70 fichiers, 1036 tests verts |

## La description dit-elle vrai ?

Oui, point par point, vérifié dans le diff : un seul fichier de production (`facturation.ts`) ; `passage-quotidien.ts` et `presentations.ts` non modifiés ; aucune migration. Les « À trancher » de la PR sont honnêtes et je les confirme.

## Mutations (une à la fois, remises ensuite ; worktree propre)

| Mutation                                                                           | Résultat                                                 |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------- |
| M1 : retirer `await figerPiecesManquantes(apporteurId)` dans `marquerVerse`        | 2 tests rouges (virement 500 €, doubles confirmations) ✔ |
| M2 : retirer le refus « régime illisible »                                         | 1 rouge ✔                                                |
| M3 : liste à virer sans repli sur le régime du jour d'émission                     | 1 rouge ✔                                                |
| M5 : clé du jour = aujourd'hui au lieu de l'émission                               | 1 rouge ✔                                                |
| **M4 : point 3, `mettreEnAttenteSiIncomplet` relit `fiche.regimeTva` comme avant** | **103 / 103 verts : MUET**                               |

## Constats

### 1. [RÉSERVE] Le point 3 de la description n'est couvert par aucun test (M4)

`regimeDuJourOuFiche` et son branchement dans `mettreEnAttenteSiIncomplet` peuvent être retirés sans qu'un test rougisse. La description n'annonce d'ailleurs aucun test pour ce point. Cas à écrire : fiche en franchise, passage à la TVA daté (effet futur ou passé) sans numéro de TVA → mise en attente selon le régime applicable aujourd'hui, pas celui de la fiche.

### 2. [RÉSERVE] `figerPiecesManquantes` écrit avant les derniers refus

Dans `marquerVerse`, le rattrapage (écriture de lignes `rattrapage` pour **toutes** les pièces de l'apporteur, pas seulement celles du virement) a lieu avant les refus « montant attendu changé », « compte », « recalcul différent du PDF ». Un virement refusé pour une autre raison laisse donc des lignes figées. C'est idempotent (`createMany` + `skipDuplicates`, donc sans risque en concurrence réelle) et factuel, mais la phrase « rien n'est écrit » du refus « illisible » n'est vraie que pour `statut`/`verseeAt`, pas pour la table des pièces figées lorsque d'autres pièces de l'apporteur étaient rattrapables.

### 3. [RÉSERVE] Une panne de la table lève au lieu de refuser proprement

`figerPiecesManquantes` n'est pas encadrée : une erreur Prisma (autre que « table absente », déjà gérée par `piecesFigeesDisponible`) remonte comme exception de l'action console, sans message métier. Avant la PR cet appel n'existait pas dans ce chemin.

### 4. [NOTE] Test de concurrence sur simulateur seulement

Le test « deux confirmations simultanées » tourne sur le simulateur en mémoire ; la seconde confirmation échoue sur « les commissions ont changé » (la PR l'écrit). Le test prouve « un seul virement », pas l'absence de course sur la vraie base. Acceptable, à ne pas lire comme une preuve base réelle.

### 5. [NOTE] Refus aussi pour les numéros d'avoir

Un avoir dont le régime ne peut être figé (régime de l'apporteur nul, `figerPiecesManquantes` fait `continue`) bloque désormais **tout** virement de l'apporteur tant que la fiche est incomplète. Voulu et annoncé ; le message ne dit pas quelle pièce, ce qui rendra le diagnostic plus long pour l'équipe.

### 6. [OK]

Arithmétique des trois cas de `autofacture-donnees.spec.ts` (999,99 / 200,00 / 1 199,99 ; 0,03 → 0,01 / 0,04 ; avoir -333,33 → -66,67 / -400,00) cohérente ; repli sur la fiche quand la table est absente conservé ; clé de cache `apporteurId|jour` correcte (M5 la prouve) ; texte du refus clair, sans donnée personnelle ni montant réel.

## Recommandation

Fusionnable après un test pour le point 3 (constat 1) ; les constats 2 et 3 peuvent être traités à part.
