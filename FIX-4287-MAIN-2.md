# Consigne S3 : remettre #4287 sur main (routine 532)

Dépôt PUBLIC : aucun montant, secret ni nom de personne. Branche `allumage/appel` (PR #4287, déjà PRÊTE avec fusion auto). Travaille et pousse SUR cette branche. Ne change aucune logique.

1. `git fetch origin && git checkout allumage/appel && git merge origin/main` (pas de rebase).
2. Trois conflits attendus : `src/lib/refonte/pages.ts`, `tests/unit/refonte/pages-socle.spec.tsx` et `tests/unit/refonte/socle-refonte.spec.ts`. Résous-les en gardant TOUTES les entrées de main (nouvelles pages de la refonte) PLUS l'entrée « appel » de la branche : union, ordre de main, sans doublon. Si un autre fichier est en conflit, garde main et réapplique le changement de la branche.
3. Vérifie qu'il reste UNE seule migration nouvelle par rapport à main : `git diff --name-only origin/main...HEAD -- prisma/migrations` ne doit montrer que `20261220160000_rendez_vous_demandes`.
4. Tests : `pnpm exec tsc --noEmit`, `pnpm exec vitest run tests/unit/refonte`, `pnpm exec vitest related --run` sur les fichiers en conflit, `pnpm exec vitest run tests/unit/ci`, puis Prettier sur les fichiers touchés. Tout doit être vert.
5. Commit du merge, puis `git push origin allumage/appel`. Jamais `--no-verify`.
6. Rapport court : `RAPPORT.md` sur une branche `verdict/fix-4287-main-2` partie de main (tête finale, résolution, tests lancés).
