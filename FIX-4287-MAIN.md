# FIX-4287-MAIN : remettre #4287 sur main et la passer prête

PR #4287, branche `allumage/appel` : en BROUILLON, en conflit avec main.
1. Fais `git fetch origin`, puis passe sur `allumage/appel` et fusionne `origin/main` dans la branche (merge, pas de rebase forcé). Résous chaque conflit en gardant le comportement de main ET l'ajout de la PR : stocker l'entreprise, un mot et la porte. Note chaque choix dans le rapport.
2. Une seule migration par lot. Si la PR ajoute une migration, vérifie qu'elle est la seule nouvelle par rapport à origin/main, renomme son horodatage pour qu'elle passe APRÈS la dernière de main, et signale-le.
3. Lance vitest sur les fichiers touchés et leurs tests, puis tsc, Prettier et ESLint sur les fichiers modifiés. Fais UNE poussée, jamais `--no-verify` ni `HUSKY=0`.
4. Si tout est vert : `gh pr ready 4287` puis `gh pr merge 4287 --auto --squash`. Si le garde-fou de file refuse, laisse la PR en brouillon et dis-le.
5. Si un plugin ou un hook refuse un appel : ne contourne pas, arrête-toi et dis-le.
6. Rapport dans `verdict/fix-4287-main`, fichier RAPPORT.md : la tête poussée, les conflits et leur résolution, les résultats réels, et l'état ready ou brouillon.
