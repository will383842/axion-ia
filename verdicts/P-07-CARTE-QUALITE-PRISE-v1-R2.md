VERDICT A CORRIGER sha=95a0c8cd (R2) : tests/briques/qualite-prise/evaluer.test.ts:230-234 ne vérifie que l'absence d'exception ; retirer la garde de src/briques/qualite-prise/evaluer.ts:157 laisse les 26 tests au vert alors que le résumé pour `null` change. Il faut affirmer le résumé « Aucune mesure disponible… » et les neuf critères « non-mesure » pour chaque entrée (null, undefined, 3, "x", []).

# Relecture R2 indépendante — studio-axion-ia-public, branche `video/P-07-CARTE-QUALITE-PRISE-v1`

- Tête vérifiée : `95a0c8cd4345a5ec77a42b7bbe724a2599fa6dca` (attendue 95a0c8cd ✔, pas de « TÊTE CHANGÉE »).
- Aucune fiche fournie : le diff est jugé seul.

## Périmètre du diff (`git diff --stat origin/master...`)

```
 src/briques/qualite-prise/evaluer.ts        | 175 +++
 src/briques/qualite-prise/index.ts          |   4 +
 src/briques/qualite-prise/seuils.ts         |  42 +++
 src/briques/qualite-prise/types.ts          |  63 +++
 tests/briques/qualite-prise/evaluer.test.ts | 312 +++
 5 files changed, 596 insertions(+)
```

- Le diff est petit, cohérent avec le nom « carte qualité prise » et n'ajoute que des fichiers neufs. C'est une brique pure, sans import réseau ni effet de bord.
- Il ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret.

## Vérifications lancées

- `npx vitest run tests/briques/qualite-prise/evaluer.test.ts` : **26/26 réussis**.
- `npx tsc --noEmit -p .` (avec `NODE_OPTIONS=--max-old-space-size=8192`, sinon tsc manque de mémoire) : 155 erreurs sur la branche contre 157 sur `origin/master`, **aucune dans `qualite-prise`**. Les erreurs de la branche sont incluses dans celles de master (même erreur décalée d'une ligne dans `tests/facecam/mesure-avant-apres.test.ts`). **Aucune erreur neuve.**
- Dépendances installées avec `pnpm install --frozen-lockfile --ignore-scripts --store-dir <tmp>`, parce que le magasin pnpm partagé est en lecture seule.

## Mutations (10 au total, code remis à l'état d'origine après chacune, rien poussé)

| #      | Mutation dans `evaluer.ts`                                                    | Résultat                 |
| ------ | ----------------------------------------------------------------------------- | ------------------------ |
| M1     | luminosité `< LUMINOSITE_MIN` → `<=`                                          | 1 test rouge ✔           |
| M2     | marge `+ MARGE_ERREUR_CALCUL` retirée du cadrage                              | 1 test rouge ✔           |
| M3     | HDR `valeur === true` → `valeur` (vérité large)                               | 1 test rouge ✔           |
| **M4** | **garde `mesures && typeof mesures === "object" ? mesures : {}` → `mesures`** | **26/26 VERTS ✘ (TROU)** |
| M5     | sonie moyenne `>= SONIE_MOYENNE_MIN` → `>` (borne -20)                        | 1 test rouge ✔           |
| M6     | résumé `aAmeliorer > 0` → `> 1`                                               | 2 tests rouges ✔         |
| M7     | bruit visage `>` → `>=` (borne 0,06)                                          | 1 test rouge ✔           |
| M8     | yeux `centreY > MAX` → `<` (condition inversée)                               | 3 tests rouges ✔         |
| M9     | `nombreFini` sans `Number.isFinite`                                           | 1 test rouge ✔           |
| M10    | crête `>` → `>=` (borne -1 dBTP)                                              | 1 test rouge ✔           |

### Le trou M4, prouvé

J'ai lancé `evaluerQualitePrise(x).resume` avec `npx tsx` sur le code d'origine, puis sur le mutant :

```
code d'origine : null => Aucune mesure disponible : cet avis ne peut pas encore vous conseiller.
mutant M4      : null => Aucune mesure exploitable : cet avis ne peut pas encore vous conseiller.
(undefined, 3, "x", [] : identiques dans les deux cas)
```

Sans la garde, `null.visage` lève une erreur. Le `catch` la rattrape et rend le résumé de repli. Le comportement visible change, mais le test « ne lève pas non plus pour une entrée nulle ou d'un autre type » (l. 230-234) vérifie seulement `not.toThrow()`. La garde de la ligne 157 n'est donc protégée par aucun test.

## Ce qu'il faut corriger

Dans `tests/briques/qualite-prise/evaluer.test.ts:230-234`, pour chaque entrée `[null, undefined, 3, "x", []]`, ajouter ces vérifications :

```ts
const avis = evaluerQualitePrise(entree as unknown as MesuresPrise);
expect(avis.resume).toBe("Aucune mesure disponible : cet avis ne peut pas encore vous conseiller.");
expect(avis.criteres.map((c) => c.cle)).toEqual([...CLES_CRITERES]);
expect(avis.criteres.every((c) => c.etat === "non-mesure" && c.conseil === null)).toBe(true);
```

Il suffit de changer le test : le code se comporte déjà comme promis. Une fois corrigé, M4 doit rendre au moins un test rouge.

## Remarques mineures (non bloquantes)

- L'alias `evaluer` exporté par `index.ts` n'est couvert par aucun test (simple réexport).
- `MesuresPrise.visage.largeur` est déclaré mais aucun critère ne le lit. C'est acceptable pour une V1, mais il pourrait servir au cadrage (visage trop petit ou trop grand).

## Comportements ajoutés et tests qui les nomment

Chaque critère (luminosité, bruit du visage, couleur de peau, sonie, crête, bruit de fond, cadrage, yeux, HDR) a un test dont le nom énonce la promesse, avec bornes exactes et voisins immédiats. Sont aussi couverts : le résumé (singulier/pluriel, priorité « à améliorer »), le vouvoiement, l'absence de blocage, NaN/Infinity et le repli `catch`. Seul manque l'effet de la garde de type de l'entrée (ci-dessus).
