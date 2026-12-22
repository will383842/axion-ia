# LOCAL-1N : verdict

## Fait
- Commit `ff468f3b9` sur `claude/local-socle` (`controle.ts`, `controle.spec.ts`).
- Le contrôle des valeurs concurrentes lit tout le bloc, plus seulement la phrase du nombre. `motifListeBlanche` reçoit le bloc entier.
  - Avant le nombre contrôlé : toute valeur d'un autre nombre, sans mot-clé ou avec le mot-clé du même indicateur, est refusée, quelle que soit son année.
  - Après le nombre : série permise seulement avec une autre année ; même année, ou mot-clé du même indicateur sans autre année, refusé.
  - La clause d'un autre indicateur, nommé par son mot-clé, reste permise.
- Dans le reste du bloc (hors phrase du nombre), seules les valeurs concurrentes sont refusées. Une phrase voisine sans nombre concurrent ne fait pas refuser pour « tournure non reconnue ».
- Choix sur `phrasesDe` : coupure GARDÉE (« hab. » coupe toujours). Le point 1 ferme la faille ; le cas « 1 280 000 hab. en 2021 » est refusé par le contrôle du bloc.
- 5 tests de refus ajoutés, motif `chiffre_plusieurs_valeurs_pour_l_indicateur`.

## Tests réels
- `prisma generate`, puis `vitest run src/server/equipe/fiche-departement` : 5 fichiers, 291 tests verts (286 avant + 5 nouveaux ; les 5 nouveaux étaient rouges avant le correctif).
- Aucun test existant n'a rougi.
- Pre-commit passé sans contournement ; pas de push forcé.

## Incertain
- Avant le nombre, un nombre sans mot-clé d'un autre indicateur (ex. « 12 communes ») dans une autre phrase du bloc est refusé : prudent, risque de faux refus.
- Seul le dossier `fiche-departement` a été testé ; pas de CI complète ni de build.
