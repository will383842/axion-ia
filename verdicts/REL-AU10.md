BON — PR n° 4569 (brouillon), relue une fois sur `abf56f0aa` contre `origin/main`. Aucun point bloquant.

**Vérifié** : 1 384 tests ciblés verts, tsc, ESLint, Prettier propres ; aucune migration, interrupteurs inchangés. Huit sondes sans une partie du correctif (verrou, relecture journal/corbeille, interrupteur, abandon unique, trace, fiche retirée, appel du worker, branchement à la clôture) : sept rouges, une verte (point 1).
**Vraie base Postgres et vraie file Redis, 4 passages simultanés** : apporteur joignable = 1 essai, 1 seule tâche en file, puis plus rien ; envoi impossible = 3 essais, puis 1 seul abandon.
**Interrupteur éteint** : ni trace, ni essai, ni envoi (à la clôture comme au rejeu).

**Non bloquant**
1. `depsExamenParDefaut().decisionMaintenue` vers `envoyerDecisionMaintenue` : aucun des 5 fichiers de tests ciblés ne rougit si on le débranche. Code lu : correct. Un petit test serait utile avant l'allumage.
2. Base muette à la lecture de l'interrupteur = lu « éteint » : décision perdue sans trace (même famille que la limite déjà dite dans `AU10.md`).
3. L'abandon est écrit avant d'être signalé (l'inverse du rattrapage voisin) : un arrêt entre les deux perd ce signal ; l'équipe a déjà eu l'alerte de départ. Les `echecs` du worker ne sont pas plafonnés à 3 comme ceux des passages voisins.
**Non joué** : build, E2E ; CI lourde non passée (brouillon).
