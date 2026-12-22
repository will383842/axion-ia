# LOCAL-5 : claude/local-souplesse remise à jour sur main

Fusion `origin/main` dans la branche (pas de rebase), commit dcb0e5b7b, poussé sans force.

## Fichiers en conflit et résolution
- `fiche-departement/plafonds.ts` : la branche n'y avait rien changé en propre ; version de main prise telle quelle (filtre `role` de `lireDepensesUsd`, appel de `sommeDepuis`).
- `fiche-departement/controle.ts` : fusion à trois voies (ancêtre = ancienne tête du socle). Main fait foi pour le socle (`phrasesDe`, structure du contrôle). Remis par-dessus : `aUneAutreUnite` (unités exclues de la concurrence), la recherche de nombre concurrent qui l'utilise, et `propositionsDe` qui retire le point final (année voisine acceptée).
- `fiche-departement/__tests__/controle.spec.ts` : tests de main conservés, tests propres de la branche (LOCAL-1O) remis.

## Tests réellement lancés
- `npx prisma generate`
- `vitest run src/server/equipe src/server/seo-pilotage/lecture-unique` : 156 fichiers, 2214 tests passés, 0 échec.
- `npx tsc --noEmit -p .` : sans erreur.
- Recherche `costLedger.(groupBy|aggregate)` hors `lecture-unique/depenses.ts` : des occurrences existent (content-gen, queue/workers), toutes déjà sur main et hors de ce lot ; le test `source-unique-des-chiffres` passe.
