VERDICT OK sha=d069795a (R2) — 5 fichiers sous src/briques/qualite-prise + tests/briques/qualite-prise, vitest evaluer.test.ts 35/35 vert, tsc sans erreur neuve (aucune dans les fichiers touchés), eslint propre, 17 mutations toutes tuées (0 survivante)

## Contexte

- Relecteur R2 indépendant, lecture seule sur le Studio (clone public dans un répertoire temporaire, rien poussé côté Studio).
- Tête vérifiée : `d069795acb08ccf154dffbf908cbc9aa7901fd4e` (locale et `git ls-remote`) : tête inchangée.
- Dépendances : `pnpm install --frozen-lockfile --ignore-scripts` avec un magasin pnpm temporaire (le magasin partagé du runner est en lecture seule) ; lockfile respecté.

## Diff (origin/master...branche)

```
src/briques/qualite-prise/evaluer.ts        | 175 +
src/briques/qualite-prise/index.ts          |   4 +
src/briques/qualite-prise/seuils.ts         |  42 +
src/briques/qualite-prise/types.ts          |  63 +
tests/briques/qualite-prise/evaluer.test.ts | 425 +
```

- Cohérent avec le nom de la branche (carte de qualité de la prise) : une brique pure neuve et ses tests, aucune autre modification.
- Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret, aucun appel réseau, aucun import externe dans la brique.
- Comportement : 9 critères dans un ordre fixe (`CLES_CRITERES`) ; une mesure absente, NaN ou infinie, ou d'un mauvais type, donne « non-mesure » sans conseil ; un `try/catch` gère une entrée piégée ; le résumé dit toujours que la prise est utilisable, jamais un refus ; tous les conseils vouvoient.

## Vérifications lancées

- `npx vitest run tests/briques/qualite-prise/evaluer.test.ts` → **35 passed (35)**.
- `NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit -p .` (sans cette option, tsc s'arrête faute de mémoire) → 155 erreurs sur la branche contre 157 sur la tête actuelle d'origin/master. **Aucune** dans `qualite-prise`. Les seules différences portent sur `tests/facecam/mesure-avant-apres.test.ts` et `tests/pinterest/s2s3-fabriquer-image-article.test.ts`, que la branche ne touche pas : elles viennent de commits ajoutés à master depuis. Aucune erreur neuve.
- `npx eslint src/briques/qualite-prise tests/briques/qualite-prise` → aucun avertissement.
- Chaque comportement ajouté a un test dont le nom énonce la promesse : chaque seuil (en dessous, au-dessus, borne exacte), le texte exact de chaque conseil, l'entrée vide, NaN et Infinity, `null`/`3`/`"x"`/`[]`, le repli du catch, le singulier et le pluriel du résumé, la priorité « à améliorer » sur « moyen », le vouvoiement et le « jamais bloquant ».

## Mutations (une à la fois, code remis après chacune, rien poussé)

| #   | Mutation                                                             | Résultat       |
| --- | -------------------------------------------------------------------- | -------------- |
| M1  | couleur `>= ECART_COULEUR_A_AMELIORER` → `>`                         | tuée (1 échec) |
| M2  | luminosité `< MIN` → `<=`                                            | tuée (1)       |
| M3  | suppression de `+ MARGE_ERREUR_CALCUL` (cadrage)                     | tuée (1)       |
| M4  | suppression de la garde `nombreFini` de la sonie                     | tuée (14)      |
| M5  | résumé `aAmeliorer > 0` → `> 1`                                      | tuée (2)       |
| M6  | sonie, -20 exclue de « moyen »                                       | tuée (1)       |
| M7  | HDR non booléen → « bon »                                            | tuée (5)       |
| M8  | suppression de `Math.abs` (cadrage)                                  | tuée (3)       |
| M9  | suppression de la garde « entrée non objet »                         | tuée (1)       |
| M10 | résumé `mesures === 0` → `< 0`                                       | tuée (2)       |
| M11 | seuil `YEUX_CENTRE_Y_MAX` 0,45 → 0,46                                | tuée (3)       |
| M12 | bruit du visage `>` → `>=`                                           | tuée (2)       |
| M13 | crête `>` → `>=`                                                     | tuée (2)       |
| M14 | bruit de fond `>` → `>=`                                             | tuée (2)       |
| M15 | luminosité `> MAX` → `>=`                                            | tuée (1)       |
| M16 | message de repli du catch confondu avec « aucune mesure disponible » | tuée (1)       |
| M17 | sonie, -11 exclue de « moyen »                                       | tuée (1)       |

Arbre de travail propre après les mutations (`git status --short` vide).

## Remarques non bloquantes

- `index.ts` exporte aussi l'alias `evaluer`, qu'aucun test n'importe (alias trivial).
- `MesuresPrise.visage.largeur` est déclaré mais aucun critère ne le lit encore.
