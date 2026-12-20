# Verdict : sujet du client avant la prise

Tête relue : 6fa6af6877a67a365e1b3a21226fa2dd6e1c7735 (branche `claude/appel-besoin`, PR #4206, brouillon, base `claude/appel-assemblage`).

Verdict : BON AVEC RÉSERVES (auteur = relecteur : relecture indépendante souhaitable).

## Ce qui change

- `besoinDepuisDetails` : ne lit que `details.unifiedType`. Seuls les six types « projet » (libellés de `unifiedTypeLabel`) donnent un sujet ; tout le reste donne `null`.
- La lecture (`lecture.ts`) lit le sujet pour les demandes pas encore prises, indépendamment de l'origine du SIRET et des faits d'entreprise.
- La carte montre « Sujet choisi par le client : … » sur une ligne à part ; la mention de source du registre ne couvre que les faits. Rien de connu : phrase `faitsAbsents` inchangée.
- Après la prise : `coordonneesMasquees` inchangé, la carte ne porte plus le sujet.

## Constats

- Réserve : `details` entier est lu en mémoire côté serveur pour en extraire une clé (Prisma ne sait pas sélectionner une clé JSON). Rien d'autre n'en sort ; couvert par les tests.
- Réserve : le libellé « Journée IA (1 journée sur site) » contient des parenthèses ; il vient du formulaire, gardé tel quel (source unique).

## Tests lancés (résultats réels)

- Dossier `demandes` : 31 fichiers, 484 tests, tous verts.
- Garde retirée (table remplacée par la valeur brute) : 6 tests rougissent ; test de la clé propre retiré : 1 rougit. Gardes remises.
- `tests/unit/ci`, a11y structure-document, rate-limit, limites-connexion-admin, delai-interne : 251 fichiers verts, 1 sauté.
- tsc, prettier, eslint des fichiers touchés : sans erreur.

## Non joué

- Capture mobile 360 px : non faite (pas de base ni de serveur lancés).
- `next build`, `bundle:check`, e2e : non joués.
