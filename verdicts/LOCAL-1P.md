# LOCAL-1P : verdict

**Fait** : `FiltreDepenses` reçoit `role?` (pris en compte dans `ou()`). `sommeDepuis` (plafonds.ts) appelle `lireDepensesUsd(tx, { depuis, role: ROLE_COUT_FICHE })` ; verrou et transaction inchangés. Liste « dette » du test non touchée. Cas de test ajouté dans `lectures.spec.ts` (filtre `role` + date). Commit `dd0fafa1d` poussé sur `claude/local-socle`.

**Tests réels** : `npx vitest run src/server/equipe/fiche-departement src/server/seo-pilotage/lecture-unique` : 28 fichiers, 582 passés, 4 ignorés, 0 échec (prisma generate fait avant). Hooks de commit exécutés normalement.

**Incertain** : Gate A complète (types, lint) non rejouée en local ; la CI de la PR #4382 fait foi.
