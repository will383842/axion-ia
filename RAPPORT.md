# Rapport : reprise de la PR #4230

Tête de la branche `claude/repli-axion-sans-apporteur` : `574cc73d05` (poussée, sans force). PR toujours en brouillon.

## Fait
Plan `verdict/arbitre-repli:PLAN.md` appliqué en entier : règles pures et lectures du renvoi, page fiche, sous-page contact, aperçu, ligne discrète de `/contact` (deux variantes), action « Écrire à » (source `relais-equipe`, repli aussi si l'interrupteur est éteint), libellé console, `not-found.tsx` supprimé. Corps de la PR mis à jour.

## Tests (réels)
- Vitest ciblé sur equipe, unified-contact, lib/equipe : 114 fichiers, 1391 tests verts.
- `vitest related` : 33 fichiers, 287 tests verts.
- `tests/unit/ci` en entier + a11y structure-document, rate-limit, limites-connexion-admin, delai-interne : 254 fichiers verts, 1 ignoré.
- tsc, ESLint des fichiers touchés, Prettier 3.9.6 : propres.
- Gardes retirées une à une, test rougi, garde remise : 308 pour « personne », contrôle de l'apporteur de la page, `notFound` sur fiche retirée, repli quand l'interrupteur est éteint.

## Reste
- Tests E2E (`equipe-repli-contact`, ajustements de `equipe-publication` et `equipe-hubs-type`) écrits mais non joués : pas de base ni de serveur dans cet environnement. À vérifier : `#formulaire` présent dans l'en-tête `location` ; sinon retirer la ligne (consigne du plan). Captures mobile/bureau non faites.
- Le plan UX n'existait pas ; § 3 du plan suivi tel quel.
- Filtre des listes/carte : non fait (hors lot, selon le plan).
