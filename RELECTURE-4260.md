# Relecture UNIQUE de la PR #4260 (correctifs du croisement des données personnelles)

Lis le diff : `gh pr diff 4260` ou `git diff origin/main...origin/claude/corr-croise-donnees`. Consigne d'origine : `git show origin/consignes/s3:CORR-CROISE-DONNEES.md`.

Ce que tu vérifies, et RIEN d'autre :
1. Chaque point de la consigne est fait.
2. Rien n'est cassé : régression, test faux, mauvaise constante.
3. Aucune coordonnée personnelle ne fuit (e-mails, Sentry, file d'attente).
4. Aucune suppression ni migration.

Les remarques de confort ne bloquent pas : mets-les dans « plus tard ». Ne demande AUCUN nouvel audit.

Interdits du dépôt public : aucun montant, secret, nom de personne ni détail de faille dans le verdict.

Verdict : `VERDICT.md`, une ligne en tête « BON », « BON AVEC RÉSERVES » ou « À CORRIGER », puis les points bloquants s'il y en a. Pousse-le sur une branche orpheline `verdict/relecture-4260` qui ne contient que ce fichier. Ne modifie pas la PR.
