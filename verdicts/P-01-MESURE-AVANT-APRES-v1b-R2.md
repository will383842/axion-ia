VERDICT A CORRIGER sha=3badbff3 (R2) : docs/facecam/MESURE-PRISE-PARFAITE.md:154-155 affirme que le nombre d'images « après » « reste `null` avec une alerte, jamais estimé en `durée × 25` », alors que outils/mesures-facecam/avant-apres.mjs:664 l'estime justement en `Math.round(dureeApres * FPS_REFERENCE)` et que le test « durée rendue » l'exige (imagesApres = 600) ; choisir : soit laisser `imagesApres` à `null` + alerte TOUJOURS en réel (et rendre le verdict `images.conforme` « non mesuré »), soit corriger la doc pour dire « déduit de la durée /son à 25 i/s, pas mesuré » — et dans les deux cas un test qui verrouille la promesse écrite.

## Contrôles

- Tête vérifiée : `3badbff3178a09063ca7212ed1e04caea7853169` (origin/video/P-01-MESURE-AVANT-APRES-v1b), pas de « TÊTE CHANGÉE ».
- Périmètre : 3 fichiers (`docs/facecam/MESURE-PRISE-PARFAITE.md` +12, `outils/mesures-facecam/avant-apres.mjs` +33/−11, `tests/facecam/mesure-avant-apres.test.ts` +232). Petit, cohérent avec le nom de branche. Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json` ; aucun secret.
- Dépendances : `pnpm install --frozen-lockfile` impossible avec le magasin par défaut (lecture seule, EROFS) ; installé avec `--store-dir $TMPDIR/pnpm-store --ignore-scripts`, lockfile figé respecté.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : 28/28 verts.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=8192`, sinon OOM) : 154 erreurs sur la branche contre 157 sur `origin/master`, et les erreurs de la branche sont un sous-ensemble strict de celles de master. Aucune erreur neuve (la branche en retire deux dans le fichier de test grâce aux `as NodeJS.ProcessEnv`).

## Mutations (10, toutes remises ; `git status` propre ensuite)

| #   | Mutation dans `avant-apres.mjs`                           | Résultat     |
| --- | --------------------------------------------------------- | ------------ |
| M1  | remet le repli `?? avant.dureeSec` sur la durée « après » | 1 test rouge |
| M2  | borne durée `<= 0.1` → `< 0.1`                            | 1 rouge      |
| M3  | supprime le `return 3` sur alerte                         | 1 rouge      |
| M4  | `new Set(["rapport"])` → `new Set()` (nom réservé retiré) | 1 rouge      |
| M5  | `deltaE > SEUIL` → `>=`                                   | 1 rouge      |
| M6  | images « après » inconnues → repli sur `avant.images`     | 1 rouge      |
| M7  | supprime l'alerte « Durée après non mesurée »             | 1 rouge      |
| M8  | bruit `b <= a` → `b < a`                                  | 1 rouge      |
| M9  | crête `> plafond` → `>=`                                  | 1 rouge      |
| M10 | ignore la couture `options.mesurerAvant`                  | 2 rouges     |

Aucun trou de mutation : les gardes ajoutées sont bien verrouillées.

## Défaut bloquant (le motif du verdict)

La seule phrase de doc qui décrit le nombre d'images est fausse :

- `docs/facecam/MESURE-PRISE-PARFAITE.md:154-155` : « Le nombre d'images « après » n'est rendu par aucune route appelée : il reste `null` avec une alerte, jamais estimé en `durée × 25`. »
- `outils/mesures-facecam/avant-apres.mjs:663-665` : « déduit de la durée rendue (25 i/s) », `imagesApres = Math.round(dureeApres * FPS_REFERENCE)` ; l'alerte n'apparaît que si la durée manque.
- `tests/facecam/mesure-avant-apres.test.ts` (« durée rendue : la durée et les images « après » viennent de la route /son ») exige `imagesApres === 600` et `comparaison.images.conforme === true`.

Conséquence : en réel, `comparaison.images.conforme` n'est pas une mesure mais un recopiage du contrôle de durée (à 25 i/s fixes) ; une prise qui perd ou duplique des images en gardant sa durée est déclarée « conforme » sur le nombre d'images. La doc (l. 121 et 140) présente ce contrôle comme une vérification à part entière. Le diff promet donc l'inverse de ce qu'il livre, sur la propriété même que la branche dit corriger (« pas de valeur inventée »).

## Remarques non bloquantes

- Le test « retourne un code non nul quand le rapport porte une alerte » utilise le vrai client vers `http://studio-aligneur:4200` et compte sur l'échec de la résolution DNS pour produire une alerte : il dépend du réseau du runner. Mieux vaut passer `dependances.client` (la couture existe maintenant). Son nom dit « non nul » alors qu'il vérifie exactement `3`.
- Le nouveau code de sortie 3 n'a aucun appelant dans le dépôt Studio (grep) : pas de rupture de script en aval.
