FAIT
PR #4524, nouvelle tête `04d8051e` (était `cc5952b7`) ; aucun conflit avec `main`, pas de rebase, push normal.
**Correctif** : `src/server/actions/equipe/collaborateurs.ts` ; `previousSlugs` seulement si `changementAdresse`. Adresse d'une page provisoire changée à la main et déjà en ligne : `noterRedirection(tx, ancienne, "retrait")` dans la transaction, donc 307 vers le contact ; jamais en ligne : 404. Changement de ville (D10) inchangé, sans empreinte.
**Tests** : `__tests__/collaborateurs.spec.ts`, cas adapté en 4 (en ligne, retirée, jamais en ligne, fiche changée entre-temps) ; 2 rougissent sans le correctif.
**Contrôles** : vitest equipe, sitemap, apporteurs-reseau : 1 035 fichiers, 13 369 passés, 0 échec (joués en deux passes, la première arrêtée à 824 fichiers verts pour paralléliser le reste) ; tsc 0 erreur ; eslint et prettier propres. E2E non jouées.
