FAIT — PR n° 4223, tête 1a15f53e7a

# Correction des 4 constats « avant allumage » (G3b)

Branche `claude/g3b-resultats-envoi`, partie de `claude/appel-avant-allumage` (PR 4213 encore ouverte). PR en brouillon vers `main`.

## Fait
1. Attribution depuis la console : résultat lu, ligne de fiche (`demande.email_non_parti`), alerte équipe (sauf « ignoré », tracé seulement), phrase affichée à l'équipe.
2. Réponse du client à l'apporteur : résultat lu et tracé avec l'identifiant de la réponse ; exception tracée aussi.
3. Gestes de l'appel : `sansErreur` garde le résultat ; trace et alerte hors « mis en file ».
4. Avenant : refus tracés (journal d'activité, motif neutre) pour l'appel et la page ; la page rend maintenant le message à la fiche.

## Pas fait
- Extension du rattrapage aux gabarits « rappeler » et « réservée » (et à la réponse du client) : ils n'ont pas de colonne de réservation propre, une remise en file à l'aveugle risquait des doublons. Leur échec laisse désormais une trace et une alerte.
- Constats 5 à 9 (« plus tard ») : non traités.

## Joué
- Tests nouveaux : 12, dont une contre-épreuve par constat (retrait de la lecture du résultat : le test rougit, puis remis).
- `tsc --noEmit` : OK. Prettier et ESLint des fichiers touchés : OK.
- `vitest related` : 77 fichiers, 1116 tests OK.
- `tests/unit/ci` en entier, structure-document, rate-limit, limites-connexion-admin, delai-interne : 252 fichiers OK, 2302 tests OK.
- Tests Postgres : non joués (base non lancée dans ce bac à sable).
