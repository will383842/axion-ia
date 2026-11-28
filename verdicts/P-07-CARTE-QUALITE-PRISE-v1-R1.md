VERDICT A CORRIGER sha=6e5adaec (R1) : tests/briques/qualite-prise/evaluer.test.ts:60 et :67, tester les bornes EXACTES 3 et 4 (couleur) et -20/-16/-13/-11 (sonie) ; :182 et resumeDe (evaluer.ts:137), tester chaque phrase de résumé et le contenu rendu (6 mutations de bornes + 5 de résumé/repli survivent)

# Relecture R1 — video/P-07-CARTE-QUALITE-PRISE-v1 @ 6e5adaec677d82dacf35ae818a00a2e1ee3208bd

Tête vérifiée : `6e5adaec` (inchangée). Aucune fiche fournie (dépôt des plans privé) : jugement sur le diff seul.

## Périmètre du diff — conforme

`git diff --stat origin/master...origin/video/P-07-CARTE-QUALITE-PRISE-v1` : 5 fichiers, +471, tous neufs.

- `src/briques/qualite-prise/{evaluer,index,seuils,types}.ts`
- `tests/briques/qualite-prise/evaluer.test.ts`

Cohérent avec le nom de la branche, brique pure (aucun import hors module, aucun réseau).
Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.

## Ce qui a été lancé

- Installation : `pnpm install --frozen-lockfile --ignore-scripts --store-dir $TMPDIR/pnpm-store`
  (le magasin pnpm par défaut est en lecture seule dans cet environnement).
- `npx vitest run tests/briques/qualite-prise/evaluer.test.ts` → **14/14 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6144`, sinon le processus tombe à court de mémoire) :
  155 erreurs sur la branche, **155 erreurs identiques sur `origin/master`** (diff des listes triées vide),
  aucune dans `src/briques/qualite-prise/**` → **aucune erreur neuve**.

## Mutations (une à la fois sur evaluer.ts, test relancé, fichier restauré ; arbre propre ensuite)

| Mutation                                                           | Résultat                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| couleur `>= ECART_COULEUR_A_AMELIORER` → `>` (4 devient « moyen ») | **SURVIT**                                                                         |
| couleur `>= ECART_COULEUR_MOYEN` → `>` (3 devient « bon »)         | **SURVIT**                                                                         |
| sonie « bonne » : -16 exclue (`>=` → `>`)                          | **SURVIT**                                                                         |
| sonie « bonne » : -13 exclue (`<=` → `<`)                          | **SURVIT**                                                                         |
| sonie « moyenne » : -20 exclue                                     | **SURVIT**                                                                         |
| sonie « moyenne » : -11 exclue                                     | **SURVIT**                                                                         |
| luminosité 0,28 exclue                                             | tuée                                                                               |
| crête -1 incluse dans « à améliorer »                              | tuée                                                                               |
| bruit visage 0,06 inclus dans « à améliorer »                      | tuée                                                                               |
| retrait de `MARGE_ERREUR_CALCUL` (cadrage 0,35/0,65)               | tuée                                                                               |
| yeux 0,25 exclue                                                   | tuée                                                                               |
| résumé « à peaufiner » réécrit                                     | **SURVIT**                                                                         |
| résumé « tout est bon » remplacé par `""`                          | **SURVIT**                                                                         |
| pluriel « point(s) à améliorer » forcé à « points »                | **SURVIT**                                                                         |
| résumé « Aucune mesure disponible » jamais rendu                   | **SURVIT**                                                                         |
| repli du `catch` rend « bon » au lieu de « non-mesure »            | **SURVIT**                                                                         |
| branche « à améliorer » du résumé jamais prise                     | tuée                                                                               |
| garde `typeof mesures === "object"` retirée                        | survit (mutation équivalente : une primitive n'a pas ces champs ; pas un reproche) |

## À corriger (tests seulement ; le code de production paraît juste)

1. **`evaluer.test.ts:60` — « grade l'écart de couleur de peau à partir de 3 puis de 4 »** : le nom promet
   « à partir de » (borne incluse), mais seuls 2,9 / 3,1 / 3,9 / 4,1 sont testés. Ajouter
   `ecartCouleurPeau: 3` → `"moyen"` et `ecartCouleurPeau: 4` → `"a-ameliorer"`.
2. **`evaluer.test.ts:67` — sonie** : `seuils.ts` écrit « bornes incluses » (-16 à -13 bon ; -20 et -11
   moyens), et `evaluer.ts:80-87` l'implémente, mais aucune borne exacte n'est testée (seulement ±0,1).
   Ajouter -16 → bon, -13 → bon, -20 → moyen, -11 → moyen.
3. **Résumé (`evaluer.ts:137`, `resumeDe`)** : quatre phrases distinctes, une seule (« utilisable » avec
   points à améliorer) est vérifiée. Ajouter un test nommé par promesse :
   - toutes mesures bonnes → « bonne qualité » ;
   - seulement des « moyen » → « à peaufiner » avec le bon nombre ;
   - singulier/pluriel (« 1 point » vs « 2 points ») ;
   - entrée vide → la phrase « Aucune mesure disponible… » (le test actuel ne vérifie que `length > 0`).
4. **`evaluer.test.ts:182` — « ne lève pas non plus pour une entrée nulle ou d'un autre type »** : ne vérifie
   que l'absence d'exception, pas le résultat. Asserter aussi neuf critères « non-mesure », sans conseil,
   dans l'ordre de `CLES_CRITERES`. Le repli du `catch` (`evaluer.ts:171`) n'est atteint par aucun test :
   le couvrir (ex. objet dont un getter lève) ou le retirer s'il est jugé inatteignable.

## Remarques mineures (non bloquantes)

- `MesuresPrise.visage.largeur` est déclaré mais n'alimente aucun critère : à documenter comme réservé, ou retirer.
- `index.ts` exporte l'alias `evaluer` sans test ni usage.
- `catch` : `[...criteres]` est une copie inutile d'un tableau déjà neuf.
- Le test « tutoiement » (`\b(tu|ton|…)\b`) est utile ; les conseils actuels sont bien au vouvoiement.
