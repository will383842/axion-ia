VERDICT A CORRIGER sha=44a1b819 (R2) : outils/mesures-facecam/avant-apres.mjs:659-662,685 — le correctif du mode réel (aucun repli de durée, images null, alertes) n'a AUCUN test : 4 mutations sur 4 survivent ; ajouter un test du mode réel avec un faux client /son (durée rendue / non rendue) qui vérifie apres.dureeSec, apres.images === null et chaque alerte ; corriger aussi les 2 erreurs tsc neuves de tests/facecam/mesure-avant-apres.test.ts:298 et :311 (`as unknown as NodeJS.ProcessEnv`).

Relecteur R2, indépendant. Tête vérifiée : 44a1b819b44ebae8d3924600b116edcd3cd3e925 (inchangée).

## Périmètre du diff (origin/master...origin/video/P-01-MESURE-AVANT-APRES-v1b)

- `docs/facecam/MESURE-PRISE-PARFAITE.md` (+12), `outils/mesures-facecam/avant-apres.mjs` (+21/-7), `tests/facecam/mesure-avant-apres.test.ts` (+122/-1).
- Le diff est petit et correspond au nom de la branche. Il ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret.

## Tests lancés

- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : 25/25 réussis.
- `npx tsc --noEmit -p .` (avec `NODE_OPTIONS=--max-old-space-size=8192`, sinon le processus manque de mémoire) : 156 erreurs sur la branche contre 155 sur master. Pour le fichier touché, master a 1 erreur (TS2345 l.168, `{}`), que la branche corrige. Mais la branche en ajoute **2 nouvelles** : TS2352 aux lignes **298:98** et **311:73**. En cause, `{ STUDIO_ALIGNEUR_URL: "…" } as NodeJS.ProcessEnv`, que le compilateur refuse ; il faut passer par `as unknown as NodeJS.ProcessEnv`. Le commit annonce une correction de « typage » et rend pourtant une erreur nette de plus.

## Mutations (code remis après chacune ; `git status` est propre à la fin)

| #   | Mutation                                                              | Résultat           |
| --- | --------------------------------------------------------------------- | ------------------ |
| M1  | l.659 : on remet `?? avant.dureeSec` (repli sur la durée « avant »)   | **SURVIT** (25/25) |
| M2  | l.685 : on remet `images: Math.round(dureeApres * FPS_REFERENCE)`     | **SURVIT** (25/25) |
| M3  | l.662 : on supprime l'alerte « Nombre d'images « après » non mesuré » | **SURVIT** (25/25) |
| M4  | l.660 : on inverse la condition (`dureeApres !== null`)               | **SURVIT** (25/25) |
| M5  | l.719 : `new Set(["rapport"])` devient `new Set()`                    | tuée (1 échec)     |
| M6  | l.745 : la borne `length > 0` devient `length > 1`                    | **SURVIT** (25/25) |
| M7  | l.745 : on supprime le `return 3`                                     | tuée (1 échec)     |

Le cœur du correctif, « plus de valeur inventée en mode réel », n'est donc protégé par aucun test. Le seul test du mode réel, « retourne un code non nul quand le rapport porte une alerte » (l.290), vérifie seulement le code 3. Or son manifeste n'a ni `depotImage` ni `depotSon` : le rapport porte déjà au moins deux alertes sans lien avec la durée ou les images. Ce test passe donc quelle que soit la valeur de `apres.dureeSec` / `apres.images`. Les nouveaux tests de seuils (`construireRapport`, crête, bruit) sont bons, mais ils couvrent du code qui existait déjà, pas le comportement ajouté.

## Problème de conception à trancher

- l.662 : en mode réel, l'alerte « images après non mesuré » est poussée **à chaque exécution**, sans condition. Avec l.745, une mesure réelle rend donc **toujours le code 3**, même quand tout est conforme : le code 0 documenté (« toutes les prises mesurées, aucune alerte ») devient inatteignable en mode réel, et le code 3 ne distingue plus un vrai écart. Deux options : un compteur ou un champ « non mesuré » qui ne compte pas dans le code 3, ou bien documenter et tester explicitement que le mode réel rend toujours 3.
- Le nom du test « retourne un code non nul » est vague, alors qu'il attend précisément 3. Le message `console.warn` du renommage « rapport » n'est pas vérifié (point mineur).

## À faire pour passer OK

1. Un test du mode réel avec un faux client (injection de `client` dans `mesurerPrise`, ou un manifeste qui porte `depotSon`/`depotImage` avec un client simulé). Il doit couvrir deux cas : (a) /son rend `dureeSec` : `apres.dureeSec` vaut cette valeur, pas d'alerte de durée ; (b) /son ne la rend pas : `apres.dureeSec === null`, l'alerte de durée est présente, et la durée « avant » n'est pas recopiée. Dans les deux cas, `apres.images === null` et l'alerte d'images est présente. Les mutations M1 à M4 doivent faire rougir ce test.
2. Un test de la borne du code 3 avec un rapport qui porte **exactement une** alerte (tue M6).
3. Corriger les deux TS2352 (l.298 et l.311).
4. Trancher l'alerte d'images inconditionnelle face au code 0 (voir plus haut).
