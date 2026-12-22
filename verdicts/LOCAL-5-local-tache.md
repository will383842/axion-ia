# LOCAL-5 : local-tache remise à jour après la fusion du socle

Branche `claude/local-tache`, fusion de `origin/main` (pas de rebase, pas de push forcé). Commit db2652095.

## Fichiers en conflit
- `src/server/equipe/fiche-departement/plafonds.ts` (add/add, deux zones).

## Résolution
- Import de `lireDepensesUsd` et corps de `sommeDepuis` : version de main (filtre `role`, lecture unique). Ancienne version de la branche non gardée.
- La branche n'apportait rien de propre dans ce fichier : rien à remettre par-dessus.
- Hors conflit, mais cassé par la signature du socle : `fiche-departement/traiter.ts` (tâche de la branche) appelait `solderCoupureFiche` avec 2 arguments ; le socle en exige 3. Ajout de l'argument `undefined` (aucun coût de coupure connu dans ce cas).

## Tests réellement lancés
- `vitest run src/server/equipe src/server/seo-pilotage/lecture-unique` : 158 fichiers, 2248 tests passés (avant la correction de `traiter.ts`).
- `vitest run src/server/equipe/fiche-departement` : 7 fichiers, 333 tests passés (après).
- `tsc --noEmit` : lancé par le pré-commit, vert après correction (première tentative rouge sur `traiter.ts`).
- Gardes du pré-commit (husky) passées, sans `--no-verify`.
- `prisma generate` a signalé une erreur de validation (DATABASE_URL absente dans cet environnement) ; les tests ont tourné quand même.

## Contrôle costLedger
`costLedger.(groupBy|aggregate)` reste présent hors `lecture-unique/depenses.ts` dans 4 fichiers hors périmètre de la branche (content-gen, queue) ; aucun dans `equipe`. Non modifiés.
