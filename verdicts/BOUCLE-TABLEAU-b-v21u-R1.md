VERDICT OK sha=594a86e4 (R1) — 8 fichiers (3 rendus, 2 types/props, 2 tests, 1 empreinte), tests 13/13 verts (boucle-effet-v21r + boucle-tableau-rendu-v21u), 2 mutations tuées (PageReference, PageReference3), tsc sans erreur neuve
Tête vérifiée : 594a86e477d1971b49d413c7cff9661f126f0cda (conforme, pas de « TÊTE CHANGÉE »).

Périmètre : +168/-8, uniquement src/briques/tableau-scene (proprietes.ts, reference/types.ts), studio-rendu/compositions/tableau (PageReference, PageReference3, PageTableau), tests/tableau (2 fichiers), tests/segments-rendu/version-compositions.json (3 empreintes). Aucun .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret.

Comportement : `finEnBoucle?: true` posé seulement sur la dernière scène quand l'entrée vaut strictement `true` ; le fondu de fin va alors vers le fond de charte (PageReference/PageReference3) ou `sc.sup.fond` en canvas (PageTableau), sinon noir inchangé. Même durée de fondu.

Preuves :

- Rendu réel des deux pages (react-dom/server, remotion mocké) : voile = fond de charte si finEnBoucle, #000000 sinon.
- Mutation PageReference (voile toujours fond) → 1 test rouge ; mutation PageReference3 (voile toujours noir) → 1 test rouge ; arbre rétabli.
- Éteint = identique, dernière scène seulement, false/"true"/1/null ignorés (tests (a)(b)) ; durée de fondu non dupliquée (d) ; aucun appelant dans moteur/services (e).
- tests/segments-rendu : les 3 empreintes modifiées correspondent. 2 échecs (version-compositions, fichiers epingle-article hors JSON) présents à l'identique sur origin/master (d40dfd6f) et sur la base de la branche : sans lien avec ce diff.
- tsc -p . et -p studio-rendu : aucune erreur dans les fichiers touchés ; seules différences vs master = 2 erreurs de tests/image-video/* non touchés (master a avancé), dette préexistante.
- pnpm install exécuté avec --store-dir temporaire (magasin par défaut en lecture seule) ; lockfile inchangé.

REMARQUES NON BLOQUANTES :

- Le rendu canvas de PageTableau.tsx (drawImage du support à globalAlpha=f) n'est prouvé que par lecture de texte (test (c)), pas par un rendu ; un test pixel-à-pixel serait un suivi utile.
- Le test (c) fige un numéro de ligne (`split("\n")[875]`) : fragile à tout ajout en amont dans PageTableau.tsx.
- Les deux échecs de version-compositions sur master (epingle-article) méritent une PR de suivi (régénérer les empreintes).
