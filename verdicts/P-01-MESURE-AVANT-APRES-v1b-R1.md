VERDICT A CORRIGER sha=95a0c8cd (R1) : TÊTE CHANGÉE (tête réelle 3badbff3, 95a0c8cd est sur video/P-07-CARTE-QUALITE-PRISE-v1) ; outils/mesures-facecam/avant-apres.mjs:664 réintroduit imagesApres = durée × 25 alors que docs/facecam/MESURE-PRISE-PARFAITE.md:154-155 promet « jamais estimé en durée × 25 » — remettre images « après » à null + alerte (comme en 44a1b819) et corriger le test tests/facecam/mesure-avant-apres.test.ts:391 qui fige l'estimation.

## Tête

- Demandée : `95a0c8cd`. Tête réelle de `origin/video/P-01-MESURE-AVANT-APRES-v1b` : **`3badbff3`** (« correctif DeepSeek (essai 1) »), précédée de `44a1b819`.
- `95a0c8cd` existe, mais c'est « P-07-CARTE-QUALITE-PRISE-v1 : correctif DeepSeek (essai 2) », contenu seulement dans `origin/video/P-07-CARTE-QUALITE-PRISE-v1`. **TÊTE CHANGÉE** : la relecture ci-dessous porte sur `3badbff3`.

## Périmètre du diff (`origin/master...3badbff3`)

3 fichiers, +266/−11 : `docs/facecam/MESURE-PRISE-PARFAITE.md`, `outils/mesures-facecam/avant-apres.mjs`, `tests/facecam/mesure-avant-apres.test.ts`.
Petit, cohérent avec le nom de la branche ; ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` (magasin local, le magasin partagé est en lecture seule) : OK.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : **28/28 verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=8192`, sinon OOM) : 154 erreurs sur la branche contre 157 sur `origin/master` ; **aucune erreur neuve**. La branche corrige les deux erreurs TS2345 de `tests/facecam/mesure-avant-apres.test.ts` (ProcessEnv). La troisième différence (`tests/pinterest/s2s3-…`) vient de `master` qui a avancé, pas de la branche.
- Mutations sur `avant-apres.mjs` (chacune restaurée ensuite) :
  - M1 retrait de la réservation du nom `rapport` → 1 test rouge (tuée)
  - M2 `return 3` remplacé par `return 0` → 1 rouge (tuée)
  - M3 retour du repli `?? avant.dureeSec` → 1 rouge (tuée)
  - M4 alerte « Durée « après » non mesurée » supprimée → 1 rouge (tuée)
  - M5 `imagesApres = null` (comportement promis par la doc) → **2 rouges** : les tests imposent l'estimation que la doc interdit
  - M6 couture `mesurerAvant` ignorée → 2 rouges (tuée)

## Défaut bloquant

1. **Valeur inventée réintroduite, contraire à la doc et au commit précédent.**
   - `44a1b819` (« plus de valeur inventée en mode réel ») mettait `apres.images = null` avec une alerte inconditionnelle : « Aucune route appelée ne mesure le nombre d'images « après » : valeur laissée inconnue, jamais estimée (durée × 25) ».
   - `3badbff3` (`avant-apres.mjs:663-664`) remet `imagesApres = Math.round(dureeApres * FPS_REFERENCE)` dès que `/son` rend une durée.
   - La doc de la même branche (`MESURE-PRISE-PARFAITE.md:154-155`) dit toujours : « Le nombre d'images « après » n'est rendu par aucune route appelée : il reste `null` avec une alerte, jamais estimé en `durée × 25` ». **Le code et la doc se contredisent.**
   - Conséquence : en réel, `comparaison.images` n'est plus une mesure. Elle redit seulement la comparaison de durée (600 = 24 × 25). Une prise après retouche qui perdrait ou doublerait des images à durée égale (VFR, images dupliquées) serait déclarée « conforme » sans alerte.
   - Le test `tests/facecam/mesure-avant-apres.test.ts:391` (« la durée et les images « après » viennent de la route /son ») porte un nom faux : `/son` ne rend aucun nombre d'images, le test fige une estimation. Même chose pour `expect(rapport.imagesApres).toBe(600)` dans le test « code de sortie 0 … » (~l. 425).
   - **À faire :** soit revenir à `images: null` avec alerte (et adapter les deux tests, ainsi que l'attente « code 0 sans alerte », qui devient inatteignable en réel tant qu'aucune route ne rend le nombre d'images), soit faire rendre ce nombre par une route réelle (`/son` ou la passe image) et tester cette valeur rendue. Dans les deux cas, doc et code doivent dire la même chose.

## Remarques non bloquantes

2. `tests/facecam/mesure-avant-apres.test.ts:291` (« retourne un code non nul … ») n'est pas hermétique. Il lance `principal` en `--reel` sans faux client, avec `STUDIO_ALIGNEUR_URL=http://studio-aligneur:4200` : un vrai client HTTP part sur le réseau. Il passe parce que l'hôte ne se résout pas et parce que le manifeste n'a pas de dépôts. Sur une machine où `studio-aligneur` existe (réseau docker), l'issue dépend d'un vrai conteneur. Injecter `dependances.client` (faux client) comme le font les tests du bloc « mode réel ».
3. Le nom de ce même test dit « code non nul » alors qu'il vérifie exactement 3 : à aligner sur la doc (« code 3 quand au moins une alerte »).
4. Les autres promesses ont un test nommé qui les prouve et qui tombe sous mutation : nom `rapport` réservé (`rapport-2.json`), codes 0/3/4/5, absence de repli sur la durée « avant », bornes inclusives crête −1 dBTP, bruit égal, ΔE00 = 10, durée 0,1 s, images ±1.
