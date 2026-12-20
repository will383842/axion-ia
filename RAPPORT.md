# Rapport recette L10

- PR : #4300 (brouillon), branche `test/recette-l10-apporteurs`.
- Commande pour relancer :
  `RECETTE_BASE_URL=https://axion-ia.com pnpm exec playwright test -c playwright.recette.config.ts`
  (navigateur imposé si besoin : `PW_CHROMIUM=/chemin/chrome`).
- Le script est exclu de `playwright.config.ts` (CI) ; `ci.yml` non touché.

## Résultat : NON JOUÉ CONTRE LA PRODUCTION

Le bac à sable de la routine bloque l'accès à axion-ia.com (proxy : HTTP 403, « ENOTFOUND » / `ERR_TUNNEL_CONNECTION_FAILED`). Une passe unique a été lancée : 14 tests sur 14 en échec réseau, aucun constat sur le site. Ce n'est pas un résultat de recette. À relancer depuis une machine qui atteint la production.

| Point                                                                 | 390 px            | 1440 px           |
| --------------------------------------------------------------------- | ----------------- | ----------------- |
| 1 hub 200, portraits -l2, alt                                         | non joué (réseau) | non joué (réseau) |
| 2 fiches 200, bas du portrait (cadre 4/5 ±2 % ou object-position bas) | non joué          | non joué          |
| 3 JSON-LD Person (worksFor #organization, image = og)                 | non joué          | non joué          |
| 4 apporteur inconnu → 307                                             | non joué          | non joué          |
| 5 plan images-equipe : 200 sans redirection                           | non joué          | non joué          |
| 6 photos -l2 en webp/avif                                             | non joué          | non joué          |
| 7 formulaire de contact visible (non envoyé)                          | non joué          | non joué          |
| 8 console sans erreur                                                 | non joué          | non joué          |

Les échecs attendus avant mise en ligne de #4295, `fix/logo-photo-cadre-4-5`, `fix/seo-pages-equipe` seront à marquer « attendu après mise en ligne ».

## Contrôles locaux

tsc OK, Prettier OK, ESLint OK, `tests/unit/ci` en entier : 255 fichiers passés, 1 ignoré ; `gate-a11y-cablage` et `portee-ne-saute-jamais-du-code` OK. Le navigateur n'a pas pu être téléchargé (réseau) ; Chromium préinstallé utilisé.
Specs e2e concernées : aucune existante (nouveau dossier ignoré par la CI).
