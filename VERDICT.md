# Verdict : coordonnées de l'entreprise dans l'espace seulement

FAIT — PR #4233, tête 39ec1b880c43baaf23c05a16421544e6ecc79d4f

## Fait

1. E-mail `apporteur-demande-via-page` : nom de l'entreprise seul ; plus de contact, téléphone, e-mail, message, ville ni SIRET (gabarit, charge de `informer.ts`, aperçu). Mention « Ses coordonnées sont dans votre espace » et lien vers l'espace.
2. Espace : masque unique (`masque-coordonnees.ts`) étendu à tout régime dès `repriseAt` ou demande terminée ; bouton « J'ai parlé au client » et bloc de coordonnées retirés ; texte « Axion-IA.com s'occupe de cette demande. » Rien n'est effacé en base.
3. `apporteur-demande-via-page` (offre de garde) et `garde-collaborateur-rappel` relus au départ : retenus si la demande est reprise. L'annonce sans régime et l'annonce « sans boutons » (déjà conçues pour partir après la reprise) partent, sans coordonnées. Réessai et e-mail garé passent par le même contrôle du worker. `garde.ts` non touché.
4. Relances : aucun envoi un jour non ouvré (arrêts toujours écrits) ; arrêt pour `attribuee`, `forcee`, `close_autre` et reprise « autre déclaration » (motifs ajoutés à `LIBELLES_MOTIF_ARRET`) ; journal neutre d'un échec de mise en file et d'un Redis absent (une ligne par cause et par passage).
5. Les deux `it.fails` de l'audit sont des tests verts.

## Joué

- tsc : 0 erreur. eslint et prettier sur les fichiers touchés : propres.
- Tests ciblés (relances 54, informer, informer-garde, gabarit, espace des demandes, masque, relecture au départ, audit) : verts.
- `tests/unit/ci` en entier, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 253 fichiers verts, 1 ignoré.
- Gardes retirées une fois puis remises : contrôle du jour ouvré (1 test rouge), lecteurs de reprise (6 rouges).

## Non joué

- Tests contre une vraie base Postgres : les tests de ces modules utilisent des doubles de base ; aucun test Postgres ajouté.
- Pas de `vitest related` complet ni de build.
- Export art. 15 : il appelle le même masque, donc il masque aussi après la reprise ; à confirmer par Will.
