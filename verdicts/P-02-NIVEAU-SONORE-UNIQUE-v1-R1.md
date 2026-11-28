VERDICT A CORRIGER sha=7e358563 (R1) : studio-rendu/src/son/chaine.ts:195 et studio-rendu/src/operations/mixage.ts:50-51 gardent la cible -14 LUFS / -1,5 dBTP en dur alors que niveau-sonore.ts se dit « une seule source » ; les lire depuis CIBLE_LUFS/CRETE_DBTP (chaînes inchangées octet pour octet) et ajouter un test nommé qui refuse ces littéraux ailleurs dans studio-rendu/src, ou restreindre explicitement la promesse au seul format v4.

## Ce qui a été vérifié

- **Tête** : `origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1` = `7e358563d08ca9e0e0f1c4ec17d6eeaba23c03e2` (tête attendue, pas de changement). Un seul commit au-dessus de `master`.
- **Périmètre** : 4 fichiers, +150 / −27. `studio-rendu/src/operations/{facecam-v4,nettoyage-audio,niveau-sonore}.ts`, `tests/rendu/niveau-sonore.test.ts`. Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec le nom de la branche.
- **Refactorisation pure, prouvée indépendamment de la fiche de tests** : script hors dépôt qui importe `facecam-v4.ts` de `master` et de la branche, et compare `filtreLoudnormMesure` / `filtreLoudnormFinal` sur 15 marges (défaut, 0, 0.1, 0.25, 0.3, 0.7, 1, 1.1, 2, 3, 4, 4.5, 5, 7.33, −1) : **30 comparaisons, 0 écart** ; `CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`, `TOLERANCE_LUFS_V4`, `MARGES_PIC_AAC_DB` identiques ; **liste des exports de `facecam-v4` identique** (API publique conservée).
- **`FILTRE_PERMIS`** (nettoyage-audio) : le `RegExp` construit a la même `source` et les mêmes drapeaux que l'ancien littéral.
- **Tests** (`npx vitest run`) : `tests/rendu/niveau-sonore.test.ts` (9 tests verts), `tests/facecam-animee/son-v4.test.ts` (vert, 1 test FFmpeg ignoré faute de ffmpeg), plus les 22 fichiers qui importent `nettoyage-audio`/`argumentsRecette` : 215 verts, 34 ignorés, **1 rouge PRÉEXISTANT** (`tests/briques/voix-maitre/mesure-v3.test.ts` « EMPREINTE de prise INCHANGÉE ») qui échoue à l'identique sur `master` — hors sujet.
  - Note d'environnement : `son-v4.test.ts` exige `npm ci` dans `studio-rendu/` (paquet `remotion`), sinon il échoue au chargement sur `master` comme sur la branche.
- **Types** : `tsc --noEmit -p .` à la racine : 43 erreurs sur la branche, **les 43 mêmes sur `master`** (diff vide), aucune dans les fichiers touchés. `tsc --noEmit -p studio-rendu` : 0 erreur. `eslint` sur les 4 fichiers : propre.
- **Mutations** (chacune restaurée ensuite) — toutes tuées :

  | Mutation                                                    | Tests rouges |
  | ----------------------------------------------------------- | ------------ |
  | `CIBLE_LUFS` −14 → −13                                      | 11           |
  | `CRETE_DBTP` −1.5 → −1                                      | 11           |
  | `PLAGE_LRA` 11 → 12                                         | 10           |
  | `MARGES_PIC_AAC_DB` sans 1                                  | 4            |
  | `toFixed(2)` → `toFixed(1)`                                 | 2            |
  | `PREFIXE_FILTRE_LOUDNORM` `loudnorm=` → `loudnorm:`         | 14           |
  | passe 2 sans `aresample=48000`                              | 9            |
  | `FILTRE_PERMIS` sans l'alternative loudnorm                 | 6            |
  | porte de bruit : `findIndex` qui ne trouve plus la loudnorm | 3            |

- Chaque comportement ajouté a un test dont le nom dit la promesse (« chaînes identiques à l'ancien code », « octet pour octet », « le site v4 garde exactement les mêmes passes », « son.py vise la même cible et la même crête »).

## Ce qui reste à corriger

1. **La promesse « une seule source » n'est pas tenue dans le paquet même.** `niveau-sonore.ts` (en-tête) et le commit annoncent « une seule source pour la cible » ; or dans `studio-rendu/src` :
   - `son/chaine.ts:195` : `"loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json"` (même cible, même crête, en dur) ;
   - `operations/mixage.ts:50-51` : défauts `lufs: -14` et `creteVraieMaxDbtp: -1.5` en dur.
     Le test de cohérence va jusqu'à l'aligneur Python mais ignore ces deux sites voisins : si la décision de niveau change dans `niveau-sonore.ts`, la chaîne du son et le mixage restent à −14 / −1,5 sans qu'aucun test ne rougisse.
     **À faire** : `chaine.ts` → `` `${PREFIXE_FILTRE_LOUDNORM}I=${CIBLE_LUFS}:TP=${CRETE_DBTP}:LRA=20:print_format=json` `` (chaîne identique octet pour octet : `${-14}` = `-14`, `${-1.5}` = `-1.5`) ; `mixage.ts` → `nombre(p.lufs, CIBLE_LUFS, …)`, `nombre(p.creteVraieMaxDbtp, CRETE_DBTP, …)`. Ajouter un test nommé (p. ex. « aucune autre source de studio-rendu/src n'écrit la cible -14 LUFS / -1,5 dBTP en dur ») qui parcourt `studio-rendu/src` hors `niveau-sonore.ts`. Les LRA (20 pour la mesure brute, 11 pour v4) sont légitimement différents et ne sont pas visés.
     **Ou**, si la fiche limite P-02 au seul format v4 : réécrire l'en-tête de `niveau-sonore.ts` pour le dire, et nommer les sites encore hors module.
2. (Information, non bloquant) Les recettes `src/moteurs/montage-{tableau,cas-concret}/recette-voix.ts` portent aussi `loudnorm=I=-14:TP=-1.5:LRA=7` ; elles vivent hors de `studio-rendu` (autre paquet), à traiter ou à écarter explicitement selon la fiche.
3. (Information) `son.py` a `PLAGE_LU = 4.0` contre `PLAGE_LRA = 11` : le test de cohérence ne compare à juste titre que I et TP ; ne pas l'élargir à la LRA sans décision.

Aucune fiche n'a été fournie (dépôt des plans privé) : impossible de vérifier quels tests de `master` elle disait figer. Les tests existants qui touchent ces chemins (`son-v4.test.ts`, `recette-voix`, `souffle-voix`, `x4`) sont inchangés par le diff et passent.
