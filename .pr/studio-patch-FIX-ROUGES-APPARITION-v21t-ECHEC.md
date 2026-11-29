# ECHEC : rien à corriger sur video/FIX-ROUGES-APPARITION-v21t (PR #1748)

- Rouge : aucun. Les 8 check-runs du dernier commit (34e0d208) sont `success` (règles de fer, tests des fichiers touchés, garde de zone, eslint/tsc différentiels, next build, tests des nouveaux fichiers de test, build réel Docker, garde interne).
- Conflit : aucun. Un `git merge --no-commit origin/master` (55 commits d'avance sur la branche) passe sans conflit ; fusion abandonnée, rien de modifié.
- Pas de patch : la consigne exige au moins un commit normal sur les fichiers de la fiche ; sans rouge ni conflit, en inventer un serait hors périmètre. HEAD de la branche est un commit de fusion, donc `format-patch` donnerait un patch vide.
- Rouges hérités : non évalués (aucun test lancé en local, pas de rouge à rejouer). Si la demande privée visait autre chose que la CI, la préciser.
