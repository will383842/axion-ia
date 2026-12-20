# Rapport FIX-4287-MAIN

Tête poussée de la PR 4287 (allumage/appel) : `8027127fe6cdeee952b2909d0aafef456924c992`

## Conflits et résolution

- `tests/unit/refonte/pages-socle.spec.tsx` : main avait allumé formations, formation-fiche et coaching ; la PR allume « appel ». Choix : liste de main + « appel », titre du test mis à jour.
- `tests/unit/refonte/socle-refonte.spec.ts` : même choix.
- `src/lib/refonte/pages.ts` : fusion automatique, « appel » à « nouvelle ».

## Migration

Une seule nouvelle par rapport à main : `20261220160000_rendez_vous_demandes`. Déjà après la dernière de main (`20261220100000_admin_codes_secours`) : pas de renommage.

## Résultats réels

- tsc : sans erreur. Prettier : conforme. ESLint : 0 erreur, 2 avertissements de frontière de modules.
- vitest related : 966 fichiers, 12276 tests passés, 25 ignorés.
- tests/unit/ci en entier + a11y + rate-limit + limites-connexion-admin + délai interne + tests/unit/refonte : 271 fichiers passés, 1 ignoré, 0 échec.
- Specs e2e visant /appel (cls-boutons-hero, sprint-a-user-journeys, etc.) : NON jouées (pas de base ni de Playwright ici). La PR ne modifie aucun spec e2e.

## État

PR laissée en BROUILLON : le passage en « prête » et la fusion automatique ont été bloqués par le contrôle d'autorisation du mode automatique (et les consignes disent « jamais prête »). À faire par Will : `gh pr ready 4287` puis `gh pr merge 4287 --auto --squash`.
