# Rapport : page d'un collaborateur claire (PC et mobile)

- **PR** : #4247 (brouillon, vers `main`), « feat(equipe): page d'un collaborateur claire, sur PC et sur mobile ». Dépend de #4231.
- **Tête** : `b3f9568191f571b5b8ca3314f4b285cd8860b597` (branche `claude/page-apporteur-claire`, créée depuis `origin/claude/pages-sans-contact-direct`).
- **Plan appliqué** : `verdict/arbitre-page-apporteur:PLAN.md`, §§ 2.1 à 2.15.

## Tests lancés (résultats réels)

- `tsc --noEmit` : sans erreur. Prettier et ESLint sur les 42 fichiers touchés : propres (un avertissement ancien sur un import de `faq-locale.spec.tsx`).
- Vitest `src/components/equipe` et `src/lib/equipe` en entier : tout vert après mise à jour des tests liés.
- `tests/unit/ci` en entier, `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` : 253 fichiers verts, 1 ignoré.
- `interrupteurs.spec.ts`, `etat-interrupteurs.spec.tsx`, route OG équipe, `Footer.apporteur.spec.tsx`, pages provisoires : verts (108 tests).
- Nouveaux tests : `secteurs-phrase`, matrice de la réponse courte (4 320 combinaisons : accords, villes, départements, secteurs, prénoms, slugs ; bornes 280 à 440 caractères et 40 à 60 mots), `page-collaborateur-claire` (logo, bouton, barre, masquage, pastille, ruban), `questionnaire-secteurs-exemples`, `photo-logo-sans-incrustation`, `tests/unit/ci/entete-cta-attrapes-par-la-fiche`.
- Gardes retirées une fois, test rougi, remise : bornes de la réponse courte, table des secteurs, branche `contactPage` éteinte, repère `data-cta` du pied.

## Ce qui n'a pas été fait

- Test E2E Playwright à 390 × 844 et captures PC et mobile (§ 5 E2E et § 6.4) : non faits (pas de base d'essai ni de serveur dans cette routine).
- `pnpm bundle:check` et `pnpm pre-pr` : non lancés. Aucun composant client ni script n'a été ajouté.
- Aperçus (`apercu`, « Ma page », console) : le logo n'y est pas passé (`logoPhoto` reste faux, ils ne lisent pas les interrupteurs).
- Les fichiers de photo avec logo incrusté (`-l`) et `composerLogo` sont gardés, non supprimés.

## Écarts au plan

- Attribut de masquage nommé `data-page-collaborateur` au lieu de `data-page-apporteur` : un contrôle existant interdit le mot « apporteur » dans la page.
- Le repère `data-cta="footer-email"` n'existe pas dans `FooterV2027` : exception nommée dans la garde de CI, à demander à l'autre session.
- Fixtures de test gardées avec d'anciens noms libres de secteurs ; les tests de secteur cité utilisent un libellé de la liste fermée.
- Les points « laissés à Will » (§ 7 du plan) ne sont pas touchés.
