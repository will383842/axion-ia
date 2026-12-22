FAIT — PR #4556 rebasée sur `main` (fd6b0e7a), sans conflit, toujours en brouillon.
- Nouvelle tête : `df01b3d5db063f765acd4516486b687ab52931a5` (ancienne : 4960bbc5). Borne : 482888a7, dernière tête de #4531. Correctif identique à celui relu (`git range-diff` : « = »).
- Diff contre `main`, 6 fichiers (+649 / −20) : `src/server/partners-sync/` (`__tests__/producteur-devis.spec.ts`, `grille/commissions.v5.json`, `producteurs/devis.ts`) ; `src/server/partners/` (`__tests__/version-des-regles.spec.ts`, `commission.ts`, `payloads.ts`).
- Vitest : partners et partners-sync 24 fichiers, 430 verts (dont empreinte, 11) ; apporteurs-reseau en 2 tranches, 571 fichiers, 7 400 verts, 3 ignorés, 6 « todo » (délai de 20 s, comme en CI).
- `tsc` (12 Go), ESLint, Prettier, contrôle de grille (v5 = `pricing.ts`), inertie, cliquet : verts.
- Poussée une fois, avec les contrôles du dépôt ; GitHub la dit fusionnable. `main` a reçu 2 commits pendant les contrôles (#4457, #4464), hors zone Partners : non rejoués dessus.
- Non joués : intégration Postgres, E2E, CI complète (brouillon).
