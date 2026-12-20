# Verdict de relecture, PR #4252

Tête relue : `585865fccce36898eafe088f1f0315607d2cf46c` (base de la PR : `claude/appel-avant-allumage`, `55745336f2`).

**Verdict : BON AVEC RÉSERVES**

## Ce qui a été vérifié
- Le diff contre la base de la PR touche 2 fichiers : `acceptation-appel.ts` et `avenant-appel-postgres.spec.ts`.
- Aucun interrupteur n'est touché. Aucune migration, file, tâche planifiée ou dépendance. Aucun `.delete(` ni `DELETE FROM` dans `src/`. Les deux `deleteMany` ajoutés sont dans le nettoyage de fin d'un test.
- Le test rougit bien sans la garde (une garde retirée à la fois, puis remise) :
  - sans `if (retraitTx && !retraitTx.remisLe) throw nonEligibleTx;` : le test « retrait posé entre les contrôles et le verrou » rougit ;
  - sans `if (resiliationTx && !resiliationTx.executeeAt) throw nonEligibleTx;` : le test « résiliation en cours » rougit ;
  - avec `maintenant` (heure d'avant la transaction) au lieu de `maintenantTx` pour la preuve et le texte : le test « une seule heure » rougit.
- Le test de pose avant verrou place bien l'écriture après les contrôles d'avant transaction et avant la première requête de la transaction. Seule la relecture avec `tx` peut donc la voir.

## Tests lancés (résultats réels)
- `avenant-appel-postgres.spec.ts` sur Postgres 16 jetable : 21 sur 21 verts.
- `vitest related` sur `acceptation-appel.ts` : 2 fichiers, 37 tests verts.
- `tests/unit/ci` en entier : 248 fichiers verts, 1 ignoré, 2271 tests verts.
- tsc : aucune erreur. Prettier : conforme. ESLint des deux fichiers : sans alerte.
- Non lancés : `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` (aucun lien avec ce diff).

## Constats
1. **Réserve, `src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts` (bloc déplacé dans la transaction, après `if (!identique) throw contratChange;`)** : la PR ne se limite pas à des tests. Le calcul du texte rempli et de la preuve passe de l'avant-transaction à l'intérieur, avec l'heure de la transaction. C'est le but annoncé (une seule heure) et le comportement observable reste le même : l'échec de remplissage rend toujours « panne / texte_modifie » par le symbole `texteImpossible`. Mais c'est un changement de logique. Correctif : le dire dans la description de la PR ; le titre `test(...)` laisse croire à du test seul.
2. **Mineur, `tests/integration/apporteurs/avenant-appel-postgres.spec.ts` (test « une seule heure »)** : l'attente fixe de 1 200 ms garantit une heure différente de celle d'avant le verrou, mais dépend d'un délai. Un runner lent affaiblirait le test sans le faire rougir à tort. Correctif facultatif : attendre que la requête soit bloquée sur le verrou plutôt qu'un délai.

Aucun constat bloquant.
