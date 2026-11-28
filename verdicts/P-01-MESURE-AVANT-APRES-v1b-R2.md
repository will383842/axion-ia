VERDICT A CORRIGER sha=95a0c8cd (R2) : TÊTE CHANGÉE (tête relue = 3badbff3) ; outils/mesures-facecam/avant-apres.mjs:663-665 estime encore les images « après » en durée × 25 alors que docs/facecam/MESURE-PRISE-PARFAITE.md:154 promet `null` + alerte, jamais estimé — laisser `imagesApres` à `null` avec alerte (ou la mesurer vraiment) et aligner le test « durée rendue » qui attend 600.

## TÊTE CHANGÉE

- `origin/video/P-01-MESURE-AVANT-APRES-v1b` pointe sur **3badbff3178a** (« correctif DeepSeek (essai 1) »), précédé de 44a1b819. Ce n'est pas 95a0c8cd.
- **95a0c8cd4345** existe dans le dépôt, mais c'est un commit d'une **autre branche** : « P-07-CARTE-QUALITE-PRISE-v1 : correctif DeepSeek (essai 2) » (contenu dans `origin/video/P-07-CARTE-QUALITE-PRISE-v1`, pas ancêtre de la branche P-01). La consigne porte donc probablement le sha de la mauvaise branche.
- La relecture ci-dessous porte sur la tête réelle, **3badbff3**.

## Périmètre du diff (origin/master...3badbff3)

3 fichiers, +266 / −11, en cohérence avec le nom de la branche :

- `outils/mesures-facecam/avant-apres.mjs` (+22/−11)
- `tests/facecam/mesure-avant-apres.test.ts` (+232)
- `docs/facecam/MESURE-PRISE-PARFAITE.md` (+12)

Le diff ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret : les seules adresses sont `r2.example` et `studio-aligneur:4200`, dans les tests.

## Ce qui a été lancé

- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` → **28/28 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6144`, sinon tsc plante en mémoire) : **154 erreurs sur la tête, 157 sur origin/master**, aucune neuve. Les deux erreurs `ProcessEnv` du fichier de test sont corrigées. La troisième erreur en moins (`tests/pinterest/s2s3-…`) vient de l'écart avec master, pas du diff.
- Dépendances : `pnpm install --frozen-lockfile` avec un magasin privé, puisque le magasin partagé est en lecture seule.

## Mutations (10 au total, toutes remises en état, `git status` propre ensuite)

| #   | Mutation                                                   | Résultat     |
| --- | ---------------------------------------------------------- | ------------ |
| M1  | remise du repli `?? avant.dureeSec` sur la durée « après » | 1 test rouge |
| M2  | suppression de l'alerte « Durée « après » non mesurée »    | 1 rouge      |
| M3  | code 3 inversé (`length === 0`)                            | 5 rouges     |
| M4  | `new Set()` (« rapport » n'est plus réservé)               | 1 rouge      |
| M5  | plafond de crête `>` remplacé par `>=`                     | 1 rouge      |
| M6  | borne de durée `<= 0.1` remplacée par `< 0.1`              | 1 rouge      |
| M7  | borne ΔE00 `>` remplacée par `>=`                          | 1 rouge      |
| M8  | suppression de l'alerte « images non mesurées »            | 1 rouge      |
| M9  | `imagesApres = avant.images` (valeur inventée)             | 1 rouge      |
| M10 | couture `mesurerAvant` ignorée                             | 2 rouges     |

Aucun trou de mutation. Chaque comportement ajouté (renommage de « rapport », codes 0/3/4/5, absence de repli sur la durée, alertes, bornes) a un test dont le nom dit la promesse.

## Défaut bloquant : la doc promet une chose, le code et le test en font une autre

- La doc (`docs/facecam/MESURE-PRISE-PARFAITE.md:154-155`, ajoutée par ce diff) dit : « Le nombre d'images « après » n'est rendu par aucune route appelée : il reste `null` avec une alerte, jamais estimé en `durée × 25`. »
- Le code (`outils/mesures-facecam/avant-apres.mjs:663-665`) fait exactement l'inverse : `const imagesApres = dureeApres !== null ? Math.round(dureeApres * FPS_REFERENCE) : null;`. L'alerte ne part que si la durée manque.
- Le test « durée rendue : la durée et les images « après » viennent de la route /son » attend `imagesApres === 600` (24 s × 25), ce qui fige cette estimation. Le commentaire du code (« déduit de la durée rendue ») le confirme.
- Le commit 44a1b819 annonce « plus de valeur inventée en mode réel ». C'en est une.

**Conséquence concrète, en mode réel.** `avant.images` vient de ffprobe (`nb_frames`, ou durée × cadence réelle, l. 335). Prenons une prise iPhone de 24 s à 30 i/s, retouchée sans défaut : avant = 720, après = 24 × 25 = 600. On obtient une fausse alerte « Le nombre d'images change après la retouche. », `comparaison.images.conforme = false`, et le **code de sortie 3** (nouveau dans ce diff). Le contrôle des images ne mesure donc rien : il compare une vraie valeur à une constante de 25 i/s.

**À faire (au choix, mais doc, code et tests doivent dire la même chose) :**

1. Faire ce que dit la doc : `imagesApres = null` toujours en réel, avec l'alerte « Nombre d'images « après » non mesuré ». Revoir alors la règle du code 3, ou rendre l'alerte informative, sinon toute prise réelle sort en 3. Mettre à jour les tests « durée rendue » et « code de sortie 0 … ».
2. Ou mesurer vraiment les images « après » (une route qui rend `nb_frames`, ou ffprobe sur le fichier « après »), puis corriger la doc.

Le simple retrait de la phrase de la doc ne suffit pas : l'estimation à 25 i/s reste fausse dès que la prise n'est pas à 25 i/s.

## Remarque non bloquante

- Le mode simulation (`valeursSimulees`, l. 461 et 574) utilise aussi `durée × 25`. C'est acceptable, puisque ce sont des valeurs simulées et annoncées comme telles.
