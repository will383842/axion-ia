# Remise à jour de la PR 4247

Tête poussée : 80cdaabb9011f92f6ed399ec666978a4b0f06c7c (merge de origin/main, push normal).

## Conflits et choix
- 15 fichiers en conflit avec #4231 (pages de collaborateurs sans contact direct), #4233, #4234.
- Contact : on garde la décision de main. Page de contact éteinte = aucun bouton, jamais de repli vers /contact. Les parties de la PR sans conflit sont conservées (bandeau collant, pastille unique, lieu, logo, etc.).
- Textes : « Rapport chiffré, en heures et en euros » et la réponse « Comment joindre » suivent main ; tests alignés.
- Tests de la PR rendus conformes à main : page-collaborateur-claire (contact éteint = aucun bouton), faq-v2 (réponse « joindre »).
- Tests en conflit résolus : aucun-contact-direct, hero-v2, pied-fiche, profil-provisoire, promesse-reponse, journee-ia (côté main) ; contact-final et gabarit-v3 (côté PR, passent).

## Tests joués
- tsc : propre. prettier : propre. eslint : 0 erreur (1 avertissement ancien).
- vitest src/components/equipe + src/lib/equipe : 1799 tests, 2 rouges corrigés puis verts.
- tests/unit/ci en entier, a11y structure-document, rate-limit, limites-connexion-admin, delai-interne : 2313 passés, 0 échec.
- e2e : aucune spec ne vise les sélecteurs ou textes changés ; Playwright non joué.

## Reste à faire
Rien : prête (la PR reste en brouillon).
