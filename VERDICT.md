BON AVEC RÉSERVES

# PR #4091 — Autofactures : régime de TVA lu sur la pièce (relecture Opus, argent et données)

- Tête relue : `f012d3fe9168890700c22a77bb7d39303f63ef53` (base `701d84751e`), relue le 2026-12-19.
- Un seul fichier de production : `src/features/apporteurs-reseau/facturation.ts`. Aucune PR modifiée par cette relecture.

## Ce qui est vérifié et tient

1. **Anciennes pièces sans régime figé** : `marquerVerse` appelle `figerPiecesManquantes(apporteurId)` avant de lire les régimes. Le rattrapage fige au régime applicable au **jour d'émission** (`regimeApplicableAu(jourParis(emiseAt))`), avoir aligné sur sa facture, origine `rattrapage`. Test « pièce de 500 € émise en franchise sans ligne figée, puis passage à la TVA : virement de 500 €, pas 600 € » vert ; rouge si l'appel est retiré.
2. **Changement de régime après émission** : une pièce déjà figée garde son régime (`skipDuplicates`, jamais d'écrasement) ; la fiche d'aujourd'hui n'est plus lue au virement ni dans la liste à virer quand la table existe.
3. **Aucun montant modifié sur une pièce émise** : le rattrapage écrit `totalHtCents / totalTvaCents / totalTtcCents = null` et n'écrase jamais une ligne existante. Aucun changement à l'émission, aux numéros, au PDF (`figerPiece` dans la transaction d'émission, numérotation et gabarit hors diff). La garde « montant recalculé = PDF » est intacte.
4. **Régime illisible** : virement refusé avec message clair, statut inchangé (test vert ; rouge si le refus est retiré).
5. **Liste à virer** : lecture seule, régime du jour d'émission, une lecture par apporteur et par jour (test vert ; rouge si on revient à la fiche ou au jour d'aujourd'hui).
6. **Table absente** : `piecesFigeesDisponible()` faux → comportement d'avant (fiche, aucune écriture).
7. **Arrondis** (valeurs fictives) : TVA sur le total HT de la pièce — 3 × 333,33 → TTC 1 199,99 ; 0,03 → 0,04 ; avoir -333,33 → -400,00. Ces tests gardent du code inchangé par la PR (ils passaient déjà).

## Réserves

### R1. Le point 3 (mise en attente d'une fiche incomplète) n'est couvert par aucun test
- Preuve : remettre `regimeTva: fiche.regimeTva` à la place de `regimeDuJourOuFiche(...)` → **141 tests verts, 0 rouge** sur les trois fichiers de la PR.
- Scénario : un changement de régime daté du jour (fiche pas encore basculée, régime vide) ; sans le correctif, les commissions passent « en attente » alors que l'émission (`regimeApplicableAu`, l. 287) saurait établir la pièce. Le correctif est juste à la lecture ; il n'est simplement pas verrouillé.

### R2. Deux définitions du « jour d'émission » d'une pièce
- `figerPiecesManquantes` prend l'`emiseAt` de la **première ligne rencontrée** (`findMany` sans `orderBy`, `autofactureEmiseAt ?? majAt`) ; `lireVirementsAFaire` prend le **minimum** sur les lignes de la pièce.
- Scénario : une ancienne pièce dont une ligne a `autofactureEmiseAt` nul (repli sur `majAt`, postérieur à un changement de régime) peut être affichée en franchise et figée en assujetti au moment du virement. Le montant attendu saisi ne correspond plus → refus « Le montant à virer a changé » ; au rechargement la liste lit la pièce figée et redevient cohérente. Échec sûr (pas d'argent mal versé), mais confus pour l'opérateur. Préexistant dans `figerPiecesManquantes` ; la PR le rend atteignable depuis le virement.

### R3. Écriture avant un refus possible
- `figerPiecesManquantes` écrit hors transaction, avant le contrôle d'illisibilité et la garde « montant = PDF ». Un virement refusé peut donc avoir figé des pièces. C'est idempotent et sans montant, donc acceptable, mais le message de la PR « rien n'est écrit » ne vaut que pour les commissions, pas pour la table des pièces figées. Une erreur de base pendant ce rattrapage remonte en exception, pas en message.

### R4. Refus sans voie de réparation décrite
- Si le régime d'une pièce reste illisible (aucun changement daté et fiche sans régime), chaque confirmation est refusée. Le message dit « Vérifiez les pièces » sans dire comment ; aucune action console ne fige une pièce à la main. À documenter.

### R5. Concurrence testée sur simulateur seulement
- Reconnu par la PR : la seconde confirmation simultanée échoue par « les commissions ont changé », pas par un refus propre ; pas d'essai sur Postgres réel.

## Tests et mutations (valeurs fictives)
- Tête : `src/features/apporteurs-reseau/__tests__` → 441 fichiers, 5 284 tests verts ; les trois fichiers de la PR : 141 verts.
- Mutations (chacune remise, `git status` propre) :
  - sans `figerPiecesManquantes` au virement → 2 rouges ;
  - sans refus « régime illisible » → 1 rouge ;
  - liste à virer sur la fiche → 1 rouge ;
  - liste à virer au jour d'aujourd'hui → 1 rouge ;
  - **mise en attente sur `fiche.regimeTva` → 0 rouge** (R1).
- Non joué ici : vérification de types complète (`tsc`), build.
- CI de la tête : Gate A per-commit et Gate D verts ; PR en brouillon (verdicts rouges par construction).

## Verdict
**BON AVEC RÉSERVES** : le virement suit désormais le régime de la pièce, aucune pièce émise n'est réécrite, numérotation et PDF intacts. Avant « prête » : un test pour R1 ; R2 à trancher (même définition du jour d'émission des deux côtés). Aucune fusion, aucun passage en « prête ».
