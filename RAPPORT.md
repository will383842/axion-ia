# Rapport FIX-4230-CONFLIT

Tête poussée : `9a2a2d9dc380d7192112e854809f39778d3d6748` (branche claude/repli-axion-sans-apporteur). Deux poussées, pas une : le correctif d'un test unitaire avait été oublié dans la première (7bba49059b).

## Résolution du conflit (traiter.ts)

Fusion de origin/main. Les deux apports sont gardés : le formulaire court de main (`court`, `unifiedContactSchemaCourt`, erreurs par champ, rappel sans téléphone) et l'option `repliAxion` (schéma `equipe || options?.repliAxion ? unifiedContactSchemaEquipe : unifiedContactSchema`, appliqué à la branche « nouveau formulaire »). Le formulaire court garde son schéma propre. Le test de garde `formulaire-court.spec.ts` attendait l'ancien texte ; il suit la nouvelle forme.

## Test e2e 27 (h) : adapté, NON joué

La page /fr/contact sert désormais `FormulaireContactCourt` (champs `#f-nom`, `#f-mail`, `#f-msg`, bloc replié `#f-tel` / `#f-ent`, bouton « Envoyer ma demande », succès « Merci, votre demande est bien arrivée. »). Le test (h) remplit ces champs. L'attente est inchangée : 307 vers `/fr/contact?depuis=relais-equipe`, aucune ligne ni coordonnée chez l'apporteur. La source `relais-equipe` est acceptée par `sourceContactDepuis`, donc la destination accepte l'envoi. Playwright et la base n'ont pas été installés : le test n'a pas été joué.
Autres specs visant cette adresse (27 h2, 29, equipe-examen, equipe-publication, equipe-repli-contact) : seulement l'en-tête 307 et l'URL, non concernées par le formulaire ; non jouées.

## Tests joués

- vitest : tests/unit/ci, tests/unit/equipe, src/features/unified-contact, src/app/[locale]/contact, src/components/forms : 283 fichiers passés, 2512 tests verts (avant le correctif du test de garde, qui a été rejoué seul vert dans cette série).
- Les hooks de commit (Prettier, ESLint sur fichiers indexés, commitlint) sont passés sur les deux commits. Prettier/ESLint lancés à la main : refusés par un plugin de confidentialité de l'environnement, non joués séparément.
- Un premier commit a échoué par manque de mémoire du hook (code 134) ; relancé avec la mémoire prévue, sans contournement.
