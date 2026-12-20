# Fin des corrections de #4213 et parcours 31 réuni

Branche : `claude/appel-avant-allumage` (PR #4213, brouillon). Tête de départ : `f7205b7d69`. Pousse sur cette branche seulement, jamais de rebase ni de force ; ne passe pas la PR « prête ».
Lis et cherche avec Read/Grep/Glob ; commandes Bash simples, une à la fois.

Contexte : la consigne `git show origin/consignes/s3:CORRECTIONS-4213.md` a été suivie en partie par une session précédente (commit `f7205b7d69` : A1, A2, A3). Relis-la, vérifie ce qui est fait, et termine le reste :
1. **A4** : trois cas en vraie base dans `tests/integration/apporteurs/avenant-appel-postgres.spec.ts` (voir la consigne).
2. Mineurs 1 à 4 et 6 de la consigne s'ils ne sont pas faits ; note du mineur 5 dans le runbook.
3. **Réunir le parcours 31** : apporte depuis `origin/claude/parcours-attribution-equipe` (PR #4215) uniquement ces trois fichiers, en les réunissant avec la version de la branche s'ils diffèrent : `tests/e2e/apporteurs-ui/31-attribution-par-l-equipe.spec.ts`, `tests/e2e/apporteurs-ui/outillage/aides-demandes.ts`, `tests/e2e/apporteurs-ui/outillage/monde-demandes.ts` (ne perds rien de ce que la branche a déjà).
4. Corrige les défauts trouvés par ce parcours (verdict : `git show origin/verdict/parcours-attribution:VERDICT.md`), puis transforme ses deux `test.fixme` en tests normaux :
   - constat 1 : après une attribution réussie depuis la fiche d'une demande, le message de résultat reste lisible et reçoit le focus (par exemple : le résultat est affiché dans la fiche après le rafraîchissement) ;
   - constat 2 : le bouton fait au moins 44 px de haut à 390 px (classe `.admin-*` jamais combinée à un utilitaire Tailwind neutralisé ; `min-h-` est permis) ;
   - constat 3 (choix retenu) : une demande attribuée par l'équipe affiche « Attribuée à un apporteur » dans la liste quel que soit son régime (aussi l'ancien régime né du formulaire), avec un test unitaire de `src/lib/equipe/etat-rappel.ts`.
5. Interrupteurs : rien ne change pour un utilisateur tant qu'ils sont éteints. Aucune migration.

Tests : rouges d'abord. Puis types (`NODE_OPTIONS=--max-old-space-size=13000`), ESLint et Prettier des fichiers changés, tests unitaires des dossiers touchés, `tests/unit/ci`, `tests/unit/e2e-harness`, Postgres `tests/integration/apporteurs/*appel*` et `rattrapage-emails-appel-postgres`, par petits lots ; si possible le parcours 31 (serveur construit). Poids de la console : plafond 683 kB jamais relevé.

Rendu : `VERDICT.md` sur la branche `verdict/corrections-4213-b` (neuve, partie de `origin/main`, ce seul fichier). Écris-le AVANT toute étape longue de fin si le crochet de commit est lent (`git commit` sur cette branche seule). Première ligne BON / BON AVEC RÉSERVES / À CORRIGER avec la tête finale ; ce qui est fait ; ce qui a été réellement joué et les résultats ; ce qui ne l'a pas été. Dépôt public : aucune donnée privée.
