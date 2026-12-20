# Corriger les 4 constats « avant allumage » de l'audit G3b

Lis `git show origin/verdict/audit-g3b:VERDICT.md` (constats 1 à 4). Branche `claude/g3b-resultats-envoi`, partie de `origin/claude/appel-avant-allumage` (PR #4213, qui touche les mêmes fichiers ; si #4213 est déjà dans main, pars de `origin/main`).
Pour chaque constat : lire le résultat rendu par l'émetteur, le tracer (événement ou ligne de journal existante, même mécanisme que les autres émetteurs), et l'afficher en console quand le geste vient d'une personne de l'équipe (message lisible, pas de refus muet). Aucun changement de comportement quand les interrupteurs sont éteints, sinon une trace. Aucune migration. Un test par constat qui rougit si on retire le correctif (fais la contre-épreuve).
Joue tsc, eslint et tests unitaires et Postgres des dossiers touchés. PR BROUILLON vers main (base `main`). Verdict dans `VERDICT.md` sur la branche neuve `verdict/corr-g3b` : `FAIT — PR n° X, tête Y` + ce qui a été joué.
