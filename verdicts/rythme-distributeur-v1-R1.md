VERDICT OK sha=7b424b74 (R1) — 5 fichiers (+1715, tous nouveaux, src/briques/rythme-video + tests), vitest 2 fichiers/109 tests verts, tsc sans erreur neuve (0 dans rythme-video), 5 mutations (densité, budget lourds, espacement même effet, mot fort, état a-venir) toutes tuées

Tête vérifiée : 7b424b74717dcfd77a03dfccc245006661699966 (conforme).

Périmètre : correspondances.ts, distributeur.ts, effets/contrat.ts + deux fichiers de tests. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Cohérent avec le nom de la branche. Aucun test de master modifié (la fiche n'étant pas fournie, le point « tests de master élargis » n'a pu être jugé).

Vérifications :

- `npx vitest run tests/briques/rythme-video/` : 109 passés.
- `tsc --noEmit` : 175 erreurs sur la branche, toutes préexistantes (180 sur master) ; aucune dans les fichiers touchés.
- Chaque règle du distributeur (densité 6/10/20 s, plein-cadre 20/30/60 s, budget lourds 1/2/3, espacement 20 s, calque/plein-cadre exclusifs, mot fort, motsMax, permis vide, a-venir, ratio, graine, pureté) a un test nommé qui la dit.
- Mutations (sur une copie, restaurée ensuite) : densité −1 s (4 échecs), `>` au lieu de `>=` sur le budget lourd (6), espacement même effet 5 s (8), exigeMotFort ignoré (5), état « a-venir » ignoré (9).

REMARQUES NON BLOQUANTES :

- `niveauDepuisDosage` accepte `generateur` sans l'utiliser (documenté dans le code) : paramètre mort à retirer si la fiche ne l'impose pas.
- Les tests figent « 3 effets lourds au-delà de 60 s » comme plafond retenu, que la fiche ne précise pas ; à confirmer avec la fiche.
- Environnement : pnpm install lancé avec `--store-dir /tmp/pstore --ignore-scripts` (magasin par défaut en lecture seule) ; sans effet sur le verdict.
