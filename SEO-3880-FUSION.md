# Consigne SEO-3880 : remettre la PR #3880 à jour avec main

Branche EXISTANTE `seo/equipe-confinement-suite` (PR #3880, brouillon, en conflit, 343 commits de retard). Ne crée ni branche ni PR. Dépôt PUBLIC : aucun secret, montant, nom de personne, chiffre de trafic.

1. `git fetch origin && git checkout seo/equipe-confinement-suite && git merge origin/main` (fusion, PAS de rebase ni de push forcé).
2. Résous les conflits en gardant l'intention de la PR (confinement de l'agent SEO : réglages remis à neuf, clé hors de l'environnement, uid réel) ET tout ce qui a été fait sur main depuis. Si main contient déjà une partie de la PR, garde la version de main et retire le doublon. Si un conflit touche `ci.yml`, `Dockerfile`, `deploy-coolify.yml`, `src/proxy.ts` ou le blog : prends la version de main et note-le dans le verdict.
3. Tests ciblés (vitest) des fichiers touchés par la PR, Prettier + ESLint sur ces fichiers, `tsc --noEmit` (tas de 10 Go). Jamais --no-verify ni HUSKY=0.
4. Pousse sur la même branche. La PR reste en brouillon.
5. Écris `VERDICT.md` (conflits résolus et choix faits, ce qui reste de la PR par rapport à main, tests réellement lancés, réserves) sur la branche `verdict/seo-3880` et pousse-la.
