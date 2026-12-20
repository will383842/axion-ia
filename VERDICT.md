FAIT — #4218 tête b26071ab1c, #4219 tête cb99f5a71c

## #4218
Branche rebasée sur `origin/main` (`git rebase --onto origin/main 785cb66bab`), sans conflit, les 4 mêmes fichiers, rien d'ajouté. Poussée avec `--force-with-lease`.
Joué : `tsc --noEmit` vert ; ESLint et Prettier sur les 4 fichiers verts ; Vitest `_vues` + `src/server/email` + `tests/unit/ci` en entier + `structure-document` + `rate-limit` + `limites-connexion-admin` + `delai-interne-sous-le-budget` : 300 fichiers verts, 1 sauté ; 3 481 tests verts, 11 sautés.

## #4219
Deux changements, aucun JavaScript client, aucune image, rien sur la personne :
- `ProfilProvisoire.tsx` : le bouton « Écrire à {prénom} » prend la variante `terracotta` déjà existante de `Button` (orange brique de la charte). `Cta` n'est pas modifié.
- `BlocAxionProvisoire.tsx` : les trois étapes sont en colonne (une par ligne, galet à gauche), à toutes les largeurs.
- Test mis à jour (2 cas ajoutés : bouton orange brique et jamais bleu ; étapes en colonne sans `grid-cols`).
Joué : ESLint et Prettier verts ; Vitest `provisoire` 17 fichiers, 131 tests verts ; `tsc --noEmit` vert ; `tests/unit/ci` en entier + `structure-document` + `rate-limit` + `limites-connexion-admin` + `delai-interne-sous-le-budget` : 252 fichiers verts, 1 sauté ; 2 301 tests verts, 11 sautés.
Contre-épreuve : variante retirée, le test du bouton rougit ; remise.
Captures `captures/page-provisoire-390.png` et `-1280.png` (rendu statique avec le CSS réel du site, sans les polices Manrope et Fraunces). Mesure : chaque étape fait 68 px de haut (une ligne) à 390 comme à 1280 px ; pas de défilement horizontal.
Non joué : `next build`, `bundle:check`, Playwright du dépôt.
