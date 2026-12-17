# Conflit de fond : PR 3936 (seo/p-autonomie-6) contre origin/main

Merge annulé, rien de poussé sur seo/p-autonomie-6. Aucune migration touchée.

## Fichiers en conflit (add/add, sauf routes.ts en contenu)
- src/server/seo-pilotage/equipe/depense/decider.ts
- src/server/seo-pilotage/equipe/depense/reserver.ts
- src/server/seo-pilotage/equipe/plafonds.ts
- src/server/seo-pilotage/equipe/routes.ts
- src/server/seo-pilotage/equipe/depense/__tests__/decider.spec.ts
- src/server/seo-pilotage/equipe/depense/__tests__/routes.spec.ts
- tests/integration/seo-equipe-depenses/concurrence.spec.ts
- tests/integration/seo-equipe-depenses/idempotence.spec.ts
- tests/unit/ci/seo-equipe-depense-l6-garde-fous.spec.ts

## Les deux versions
- Branche : lot L6 (commits ae319bc, 334798a, 8eb2bc1) : réservation des dépenses, plafond DECIMAL, run_id exigé hors forfait, clé de réservation rejouée refusée.
- main : « SEO l7 (#3933) », commit 888077fa09, qui réécrit les mêmes fichiers (L6 déjà fusionnée sous une autre forme). Écart sur plafonds.ts (~37 lignes), reserver.ts, decider.ts.
- Il s'agit de logique de dépense (argent) : pas de résolution automatique.

## Recommandation
Les fichiers sont ajoutés des deux côtés, donc l'historique de la branche et celui de main ne partagent pas la même version de L6. Partir de main (qui porte l7), puis rejouer seulement les ajouts propres à p-autonomie-6 (verrou par passage à bail de 3 h, run_id comparé pour la forme {passage, type}) par-dessus. Relecture humaine obligatoire sur plafonds.ts, reserver.ts et decider.ts.
