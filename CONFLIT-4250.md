# PR #4250 : résoudre le conflit avec main

Branche : `claude/suivi-4233-annonce-reprise`. Travaille sur cette MÊME branche.

1. `git fetch origin && git checkout claude/suivi-4233-annonce-reprise && git merge origin/main`, en merge normal : pas de rebase, pas de force.
2. Résous chaque conflit.
   - Garde ce qu'apporte main (d'autres PR fusionnées depuis : #4231, #4213, #4233, etc.).
   - Remets par-dessus l'intention de la PR : l'annonce de reprise et les changements de `relances.ts` décrits dans sa description.
   - Si les deux font la même chose, garde la version de main.
3. Contrôles sur les fichiers touchés : tsc, eslint, et les tests vitest des fichiers en conflit.
4. Pousse normalement, sans `--no-verify` et sans `HUSKY=0`.

Ce que tu ne touches pas : aucune migration, aucun workflow, `Dockerfile` ni `_layout.tsx`.

Rapport court (fichiers en conflit, choix faits, tests) : `RAPPORT.md` sur une branche orpheline `verdict/conflit-4250` qui ne contient que ce fichier.
