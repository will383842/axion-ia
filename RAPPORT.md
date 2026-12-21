# Rapport FIX-4287-MAIN-2

- Tête finale de `allumage/appel` : `2ca1d5b514` (merge de `origin/main`, poussé, sans rebase).
- Conflits : `pages.ts`, `pages-socle.spec.tsx`, `socle-refonte.spec.ts`. Union des entrées de main plus `appel` à « nouvelle » (audit et prix-audit-ia restent à « nouvelle »). Intitulés de tests mis à jour.
- Ajustement : le test « ancienne » de `pages-socle.spec.tsx` prenait `audit`, désormais allumée ; remplacé par `audit-niveau` (ancienne).
- Migration nouvelle vs main : uniquement `20261220160000_rendez_vous_demandes`.
- Tests verts : `tsc --noEmit` (14 Go de mémoire), `vitest run tests/unit/refonte` (143), `vitest related` (517), `vitest run tests/unit/ci` (2313), Prettier sans changement.
- Note : le premier essai de commit a échoué (commitlint, sujet sans type) ; refait en `chore:`, sans `--no-verify`.
