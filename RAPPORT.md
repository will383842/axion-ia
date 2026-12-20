# Rapport : remise de #4295 sur main

Tête poussée de `fix/logo-l2-partout` : `6c5516129dc2069f97f40eabf0285e04d0460ff5`

## Fusion

- `git merge origin/main` : un seul conflit, `src/app/[locale]/equipe/[slug]/contact/page.tsx`. Résolu avec la structure de main (renvois 307, contrôles de sollicitation et de pause) et la lecture unique de l'interrupteur logo de #4295 passée à `ficheDepuisMembre`.
- Un test mal fusionné automatiquement (`src/app/sitemaps/images-equipe.xml/__tests__/route.test.ts`, état éteint) attendait l'adresse avec logo : remis à l'adresse sans logo. Les tests des deux états sont gardés.

## Résultats réels

- `vitest run` des dossiers demandés : 430 fichiers, 5633 tests verts, 3 rouges au premier passage.
  - Sitemap images : corrigé, puis 10/10 verts.
  - `src/app/api/calendly/client-event/__tests__/route.test.ts` : 2 tests rouges (délai de 5 s, catégorie `CLIENT_CALL_BOOKED`). **Mêmes 2 rouges sur `origin/main` seul**, la PR ne touche pas à Calendly : non causés par #4295, non corrigés (zone interdite). Les autres tests Calendly passent.
- `tsc --noEmit` : vert.
- Prettier sur les 20 fichiers `.ts/.tsx` de la PR : vert.
- ESLint sur les mêmes fichiers : 0 erreur, 2 avertissements de frontière de modules dans `src/features/apporteurs-reseau/supports/reseaux/personne.ts`.
- Hook de pré-commit : vert.
- e2e : `tests/e2e/equipe-publication.spec.ts` est touché par la fusion ; non joué (pas de base ni de navigateur dans ce bac).
- PR laissée en brouillon, une seule poussée de la branche de travail.
