VERDICT OK sha=d68c6606 (R1) — 13 fichiers (4 src, 9 tests), 9 fichiers de tests touchés lancés : 169 passés/2 ignorés ; tsc : 162 erreurs identiques à master (écart = ordre d'union seulement) ; mutation (retour au défaut coupé sur memoireCentrale) tuée par 2 tests nommés ; aucun fichier interdit touché.

Détails

- Tête vérifiée : d68c66068c45a9f844ec26ccb0ca4dba77494aa6.
- Périmètre : aucun fichier sous .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret.
- Code : les 3 lectures (memoireCentrale, memoireCasConcret, memoireTableau) passent à `lireParametre(cle, true) !== false` ; échec de lecture → `false` (défaut sûr). `adaptations_reseaux.actif` reste à `=== true`, éteint par défaut. Cohérent entre interrupteurs-ecriture.ts (affichage) et les services (lecture) : pas de divergence écran/service.
- Cas limite examiné : la garde « double clic » de `definirInterrupteurEcriture` ne compare plus qu'à la valeur ÉCRITE ; sans cela, « allumer » une mémoire absente (allumée par défaut) n'écrirait rien. Correct.
- Tests nommés : « absent : allumé », « `false` écrit : éteint », « une autre valeur écrite n'éteint pas », « lecture qui échoue : éteint » (×3 clés), plus l'affichage par défaut dans reglages-interrupteurs-ecriture.test.ts. Tests existants ajustés (réglages, mémoire-centrale, cas concret, tableau, inventaire usine).

REMARQUES NON BLOQUANTES :

- Commentaires qui disent encore « coupé / éteint par défaut » : src/domaine/ecriture-commune/contrat-format.ts:65-66, src/moteurs/montage-cas-concret/outils.ts:69, src/moteurs/montage-cas-concret/memoire-commune.ts:5, src/services/cas-concret-branchements.ts:444, src/services/memoire-ecriture.ts:2, src/services/tableau-scripts/index.ts:125. À corriger en PR de suivi.
- Pas de test d'intégration montrant que la génération appelle bien la mémoire quand le réglage est absent (seul le prédicat « allumée » est prouvé).
- Les estimations de coût du tableau (tableau-creation.ts:1542) intègrent désormais le bloc mémoire par défaut : à confirmer côté produit.
- Environnement : dépendances installées avec un store pnpm temporaire (--ignore-scripts) ; tsc nécessite NODE_OPTIONS=--max-old-space-size=6000.
