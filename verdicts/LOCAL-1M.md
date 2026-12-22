# LOCAL-1M : verdict

**Fait** (commit df383022d sur `claude/local-socle`) :
- `motifListeBlanche` : une proposition « série » n'est acceptée que si elle vient après la proposition du nombre contrôlé et porte une année `en AAAA` différente de `annee`. Sinon `chiffre_plusieurs_valeurs_pour_l_indicateur`.
- Phrase du nombre choisie par position (`phraseDe`, n-ième proposition identique), plus par `includes`.
- 4 tests de refus ajoutés (les 4 cas de la consigne), avec contrôle du motif.

**Tests réels** : `vitest run src/server/equipe/fiche-departement` : 286 passés, 0 échec (282 avant + 4). Aucun test existant n'a rougi. tsc et eslint passés au pré-commit.

**Incertain** : pas de test dédié au cas « 1 450 000 / 450 000 » pour la sélection par position (couvert seulement par les suites existantes).
