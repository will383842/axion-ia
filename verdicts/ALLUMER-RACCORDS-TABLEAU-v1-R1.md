VERDICT OK sha=f50c4c64 (R1) — 5 fichiers (1 src, 4 tests), vitest raccords-reglage + tests/usine (19 fichiers, 369 tests verts), tsc 162 erreurs = identique à master (0 neuve), mutation `!== false`→`=== true` tuée (15 échecs)

Tête vérifiée : f50c4c64 (HEAD = f50c4c646b6a…). Pas de « TÊTE CHANGÉE ».

Périmètre : seul src/services/tableau-branchements.ts est modifié (défaut `false`→`true`, `=== true`→`!== false`, y compris le repli `.catch(() => true)`). Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret.

Comportement → test nommé :

- absent ⇒ allumé : raccords-reglage « (a') réglage absent … » et « (a) réglage absent : les outils portent raccords: true »
- seul `false` exact éteint ; "true", 1, null, "oui", {} ⇒ allumé : (a) et (a')
- lecture qui lève ⇒ défaut sûr allumé : « (a bis) »
- texte du service figé : « (c) »
- inventaire G7-06 : tableau.test.ts passe à `allume`, motif mis à jour.

REMARQUES NON BLOQUANTES :

- Le diff ajoute aussi deux lignes d'inventaire hors du sujet « raccords » (divers.test.ts : epingles.articlesAuto + 3 exclusCles ; facecam-animee.test.ts : facecamAnimee.ameliorerPrise). Elles décrivent du code existant (vérifié dans src) et passent, et master est aussi vert sans elles ; à justifier ou sortir dans une PR de rattrapage d'inventaire.
- tsc a 162 erreurs préexistantes sur master (mêmes sur la branche) ; à traiter à part.
- Pas de test nommé distinct « false en base éteint » (couvert dans (a)/(a') et (b bis)).
- Mutation de `.catch(() => true)` → `() => false` non essayée séparément (le test (a bis) devrait la tuer).
