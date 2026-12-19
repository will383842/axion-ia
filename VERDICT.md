BON AVEC RÉSERVES

# Relecture PR 4112 — « test(journal-appels): gardes schema, chiffrement, identifiants, registres »

Tête relue : `669c05d75cc0252f1570589ff36cfc71673865bb` (branche `claude/tests-journal-appels`, base `claude/rgpd-journal-appels` = PR 4096). Un seul fichier ajouté : `tests/unit/ci/le-journal-d-appel-schema-secrets-et-registres.spec.ts` (390 lignes, 23 tests, tous verts sur la tête). Lecture seule : les mutations ont été jouées dans un worktree jetable, rien n'est poussé sur la PR.

## Les 4 mutations (la règle saute → le test rougit-il ?)

| #   | Mutation                                                                                             | Résultat                                       |
| --- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| M1  | `parole-appel.ts` : `return chiffrerParole(propre)` → `return propre` (écriture en clair)            | ROUGE : 3 tests du bloc (b) (l. 217, 229, 237) |
| M2  | `schema.prisma` : suppression de `@@index([controle, declareAt])` du modèle `TeamMemberDemandeAppel` | ROUGE : test d'index ordinaires (l. 128)       |
| M3  | `rgpd-erase.ts` l. 217 : `campagneExcluePar: null` → un nom                                          | ROUGE : 2 tests (l. 332 et l. 375)             |
| M4  | `export-client.ts` l. 131 : ajout de `campagneExcluePar: true`                                       | ROUGE : test d'export (l. 337)                 |

Les quatre règles testées rougissent vraiment.

## Constats

1. **Gardes sans objet aujourd'hui** — `spec.ts:246-266` et `spec.ts:316-330` : aucun module de production n'écrit encore `teamMemberDemandeAppel` (create/update/upsert) ; seuls `export-client.ts` et `rgpd-erase.ts` y touchent, en lecture ou en effacement. `ecritures` ne correspond donc à aucun fichier, `fautifs` reste vide quoi qu'il arrive, et le test de la l. 316 ne voit aucune ligne `saisiPar:` à contrôler. Ces deux tests sont des gardes pour un futur écrivain, non éprouvées : elles passent sans rien prouver. Réserve principale. À éprouver dès le premier écrivain (ou ajouter un test qui la fait rougir sur un faux fichier).
2. **Garde presque vide** — `spec.ts:196-200` : `connu || parDefaut` avec `schema.includes(nom)` (sous-chaîne) ou `/_idx$/`. Un index SQL supplémentaire nommé `…_idx` passe sans être déclaré ; le seul vrai filet est le `toHaveLength(7)` de la l. 195, qui oblige à retoucher le test à chaque index ajouté.
3. **Liés au texte du schéma, pas à sa structure** — `spec.ts:284` (`/Chiffr/`), `:287` (`CHIFFRÉS`), `:306` (« Identifiant d'administrateur, jamais un nom »), `:366` (« Identifiant du contact joint (sans clé étrangère) »), `:155` et `:178` (noms d'index cités en commentaire), `:370` (les 6 lignes au-dessus du modèle). Reformuler un commentaire `///` les fait rougir sans aucun défaut de fond. Fragiles par construction ; ce sont les seuls tests du fichier dans ce cas, le reste lit des structures (colonnes, index, types).
4. **Garde qui ne lit qu'une forme** — `spec.ts:343` : n'interdit que `saisiPar: x.saisiPar,` en fin de ligne ; `{ ...l }` ou `saisiPar: String(l.saisiPar)` passent. De même `spec.ts:387` pour `campagneExcluePar` (une seule forme, et `rgpd-reseau-apporteur.ts` n'y est probablement pas concerné : test faiblement utile).
5. **Dépendance de l'ordre des PR** — le fichier lit `prisma/migrations/20261218100000_demandes_appel_reel/migration.sql` et `docs/rgpd/demandes-garde.md` (l. 25, 349), qui viennent de la PR 4096 : il ne passe que si 4096 est fusionnée avant. Normal pour une PR empilée ; à ne pas fusionner dans le désordre.
6. Point positif : le test (b) sur `parole-appel` appelle la vraie fonction (comportement) et non la lecture du source ; la mention « jamais de repli en clair » est vérifiée par exécution (clé absente, clé invalide).

## Conclusion

Tests utiles : les quatre règles éprouvées rougissent. Réserves : deux gardes encore creuses faute d'écrivain (1), et quelques tests liés à la formulation des commentaires du schéma (3). Rien ne bloque la fusion ; corriger 1 et 3 serait préférable.
