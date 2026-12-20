# Corrections de la PR 4205 après la relecture d'ensemble

Branche de travail : `claude/avenant-2-11-parcours` (PR en brouillon, tête de départ attendue `fc05703022`). Commits et push sur cette branche. La PR reste en BROUILLON, aucune fusion, aucun rebase, pas de mise à jour depuis main.

Pour lire et chercher : outils Read, Grep, Glob. Commandes Bash simples, une à la fois.

## À corriger
Lis d'abord `git show origin/verdict/relecture-4205-finale:VERDICT.md` (il est complété pendant ton travail : refais un `git fetch` et relis-le juste avant de finir, et corrige aussi les défauts ajoutés depuis, s'ils sont prouvés et dans le périmètre).
1. « Mes documents » de l'espace, interrupteur du contrat 2.11 éteint APRÈS un avenant n° 2 accepté : la ligne de l'avenant n° 2 est titrée « Avenant 2.8 ». Le titre doit venir de la version réellement enregistrée sur la ligne, jamais de l'état actuel de l'interrupteur. Cherche le même défaut ailleurs (fiche de la console, e-mails, téléchargement, export) et corrige-le.
2. « Proposer à tous » en console : si l'interrupteur change entre l'aperçu et le clic, c'est l'autre avenant qui part. L'action doit recevoir la version affichée à l'aperçu, la comparer côté serveur à la version en vigueur au moment du clic, et REFUSER avec une phrase claire à l'écran si elle a changé, sans aucun envoi. Vérifie dans la même passe la proposition à un seul apporteur et le renvoi : même règle.

Ne change aucun texte contractuel validé ni aucune empreinte. Interrupteur éteint = même comportement que main. Aucune migration.

## Preuves
Pour chaque correction : un test qui rougit sans elle. Lance les tests ciblés, `tests/unit/ci`, les types, ESLint et Prettier sur les fichiers touchés ; `pnpm bundle:check` si la console est touchée (plafond jamais relevé). Dis ce qui n'a pas été joué.

Livraison : push sur la branche, puis branche `verdict/corrections-4205` avec `VERDICT.md` (tête, résultat BON / BON AVEC RÉSERVES / MAUVAIS, corrections, tests réels, reste). Aucun détail privé, dépôt public.
