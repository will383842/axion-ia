# Conflit de fond : PR 3936 (seo/p-autonomie-6) contre main

Merge annulé, rien poussé sur la branche. Zone : plafonds de dépense de l'équipe SEO (argent).

## Fichiers en conflit (9)
- src/server/seo-pilotage/equipe/plafonds.ts, depense/decider.ts, depense/reserver.ts, routes.ts
- depense/__tests__/decider.spec.ts, routes.spec.ts
- tests/integration/seo-equipe-depenses/concurrence.spec.ts, idempotence.spec.ts (add/add)
- tests/unit/ci/seo-equipe-depense-l6-garde-fous.spec.ts (add/add)

## Les deux versions
- Branche : constante `PLAFONDS_EQUIPE` (4 plafonds fixes, lus de `lecture-unique/plafonds-equipe.ts`) ; `accorder(cumuls, demande, plafonds = PLAFONDS_EQUIPE)`.
- main : aucun montant dans le dépôt public ; `plafondsEquipe()` lit des variables d'environnement et renvoie `null` si l'une manque ; `accorder` refuse alors avec le code `plafonds_absents` (échec fermé).

## Recommandation
Garder la version de main (variables d'environnement, échec fermé) : le dépôt est public et ne doit contenir aucun montant. Refaire les changements de la branche par-dessus l'API `plafondsEquipe()` / `plafonds_absents`, puis réécrire les tests add/add pour injecter les plafonds. À faire à la main par l'auteur de la PR : le sens des montants est une décision d'argent.
