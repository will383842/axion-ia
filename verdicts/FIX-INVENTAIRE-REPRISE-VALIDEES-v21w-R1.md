VERDICT OK sha=caafd4ae (R1) — 1 fichier (tests/usine/inventaire/site-et-visuels.test.ts, +2/-1) ; master rouge → branche verte sur tests/usine/interrupteurs-inventaire.test.ts (24/24) + site-et-visuels + encart-6-reprise-validees (56/56) ; tsc identique à master (154 erreurs d'environnement, 0 neuve) ; mutations M2-M6 tuées, M1 (etat) survit comme sur les clés déjà en table (défaut préexistant du harnais)

## Tête

`origin/video/FIX-INVENTAIRE-REPRISE-VALIDEES-v21w` = `caafd4aeba284b08b2cf75dda8f14d497c217aa2` (attendu caafd4ae : conforme). Deux commits au-dessus de master `7dfcb7c5` : c01b6d7b (ajout de la ligne), caafd4ae (compteur 6 → 7).

## Diff (seul, sans fiche)

- `git diff --stat origin/master...` : **1 fichier**, `tests/usine/inventaire/site-et-visuels.test.ts`, 2 insertions, 1 suppression.
- Ajout dans `constantes` : `{ cle: "site.repriseValidees", etat: "eteint", appel: "src/services/site-videos.ts", motif: /PARAM_REPRISE_VALIDEES, false\)\) === true/ }`.
- `nombre.constantes` : 6 → 7.
- Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json` ; aucun secret ; aucun code de `src/**` modifié. Le diff est petit et cohérent avec le nom de la branche (faire entrer la clé de reprise des vidéos validées dans l'inventaire des interrupteurs).
- La clé existe sur master : `src/services/site-videos.ts:881` (`PARAM_REPRISE_VALIDEES = "site.repriseValidees"`), lue en `:885` par `(await lireParametre<boolean>(PARAM_REPRISE_VALIDEES, false)) === true`. Le motif correspond exactement à cette ligne.

## Tests lancés

- **Master (fichier de domaine remis à l'état de master)** : `npx vitest run tests/usine/interrupteurs-inventaire.test.ts` → **1 échec / 24** : « recensement : chaque appel lireParametre de src/\*\* est en table ou exclu… » → `services/site-videos.ts:885 : clé « site.repriseValidees » ni en table ni exclue`. C'est le rouge que la branche corrige.
- **Branche** : `npx vitest run tests/usine/interrupteurs-inventaire.test.ts tests/usine/inventaire/site-et-visuels.test.ts tests/site-videos/encart-6-reprise-validees.test.ts` → **3 fichiers, 56/56 verts**.
- `NODE_OPTIONS=--max-old-space-size=12288 npx tsc --noEmit -p .` : 154 erreurs sur la branche, **154 identiques sur master** (diff vide). Toutes viennent de l'environnement : `remotion` / `@remotion/renderer` absents (installation `--ignore-scripts` sur un magasin pnpm local, le magasin partagé étant en lecture seule), `RouteContext` / `LayoutProps` (types Next non générés). Aucune dans `tests/usine/**`. **0 erreur neuve.** (Avec le tas par défaut, tsc meurt en OOM vers 4 Go, sur master comme sur la branche.)

## Mutations (jugées par `tests/usine/interrupteurs-inventaire.test.ts`, restauration après chacune)

| #   | Mutation                                            | Résultat                         |
| --- | --------------------------------------------------- | -------------------------------- |
| M1  | `etat: "eteint"` → `"allume"` sur la nouvelle ligne | **survit** (24/24)               |
| M2  | compteur `constantes: 7` → `6`                      | tuée                             |
| M3  | compteur `constantes: 7` → `8`                      | tuée                             |
| M4  | source `PARAM_REPRISE_VALIDEES, false)` → `true)`   | tuée (motif « défaut constaté ») |
| M5  | `appel` → `src/services/kb-site.ts`                 | tuée                             |
| M6  | ligne retirée (compteur laissé à 7)                 | tuée (2 échecs)                  |

### Sur M1 (non bloquant, hors périmètre du diff)

Pour les clés **par constante**, le harnais ne confronte pas le champ `etat` à la source : seuls les tests « clés littérales » (l. 454-458) et `INTERRUPTEURS_PRODUCTION` (l. 504-509, où `site.repriseValidees` ne figure pas) le lisent. La **même mutation survit sur la clé déjà présente** `site.passeportParClaude` (vérifié : 24/24). Le défaut existe donc déjà sur master et ne vient pas de la branche.

La promesse « éteint par défaut » reste prouvée deux fois : (1) par le **motif**, qui fige `false)) === true` (M4 tuée) ; (2) par `tests/site-videos/encart-6-reprise-validees.test.ts:42`, `expect(await site.repriseValideesAllumee()).toBe(false)`.

Suggestion pour une branche à part (pas une condition de ce verdict) : dans « clés par constante : texte lu (sans import) et défaut constaté », exiger que `etat === "eteint"` corresponde à un motif contenant `false)` (et `"allume"` à `true)`), pour que le champ `etat` cesse d'être purement déclaratif.

## Promesses ↔ tests nommés

- « la clé site.repriseValidees entre dans la table » → `recensement : chaque appel lireParametre de src/** est en table ou exclu avec son motif (et aucune exclusion morte)` (rouge sur master, vert sur la branche).
- « éteint par défaut » → `clés par constante : texte lu (sans import) et défaut constaté` (via le motif, M4) + `encart-6-reprise-validees.test.ts:42`.
- « compteur 6 → 7 » → le contrôle de dénombrement `nombre` (M2, M3, M6 tuées).

## Fiche

Aucune fiche fournie (dépôt des plans privé). Le contrôle « tests de master élargis comme écrit » ne peut donc porter que sur le diff : il élargit bien la table du domaine `site-et-visuels` et son compteur, sans rien retirer.
