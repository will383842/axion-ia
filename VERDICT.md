FAIT — PR #4231, tête 6188a3176189513a3b2a1268d23888cd826ae212

Joué : tsc (propre) ; eslint et prettier des fichiers touchés (propres) ; vitest sur `src/components/equipe` (42 fichiers, 483 tests verts), `ma-page` de l'espace apporteur, `src/app/[locale]/equipe` et `tests/unit/ci` (une première passe a montré 6 échecs, tous corrigés puis `src/components/equipe` rejoué en vert).

Non rejoué après la dernière correction : `tests/unit/ci` entier, `a11y/structure-document`, les tests e2e (Playwright non lancé). L'e2e `27-demandes-depuis-page` cherche un lien « Réserver un appel » sur la page de confirmation du formulaire, non modifiée.

Point à décider : la page `/equipe/<slug>/contact` répond 404 si `equipe.contact_page` est éteint, alors que le bouton y mène désormais toujours.
