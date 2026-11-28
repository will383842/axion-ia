VERDICT OK sha=7b372a60 (R2) — 3 fichiers (outils/mesures-facecam/avant-apres.mjs, tests/facecam/mesure-avant-apres.test.ts, docs/facecam/MESURE-PRISE-PARFAITE.md) ; vitest 29/29 ; tsc sans erreur neuve ; 6 mutations, 6 rougies

## Tête

`origin/video/P-01-MESURE-AVANT-APRES-v1b` = `7b372a60ad909a8cde24b596f9f37f7bd8ac2408` : tête conforme.

## Diff (origin/master...branche)

```
 docs/facecam/MESURE-PRISE-PARFAITE.md    |  12 ++
 outils/mesures-facecam/avant-apres.mjs   |  34 +++--
 tests/facecam/mesure-avant-apres.test.ts | 251 ++++++++++++++++++++++++++++++-
 3 files changed, 286 insertions(+), 11 deletions(-)
```

Petit et cohérent avec le nom de la branche (outil de mesure avant/après de la face caméra). Aucun chemin
interdit touché (`.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`), aucun secret.

Ce que le code change :

- en réel, la durée « après » ne retombe plus sur la durée « avant » : `null` + alerte ;
- en réel, le nombre d'images « après » n'est plus estimé en `durée × 25` : seule `passe.resultat.images` est reprise, sinon `null` + alerte ;
- le nom `rapport` est réservé à la synthèse (une prise `rapport.mp4` devient `rapport-2.json`) ;
- code de sortie `3` quand au moins un rapport porte une alerte ;
- coutures de test : `options.mesurerAvant` et `principal(argv, env, dependances)` (client et mesure locale injectables) ; `construireRapport` exporté.

## Vérifications lancées

- `pnpm install --frozen-lockfile` (avec un magasin pnpm local : celui du runner est en lecture seule) : OK.
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : **29 passés sur 29**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6144`, sinon manque de mémoire) : 188 lignes d'erreurs sur la branche
  contre 193 sur `origin/master`, toutes préexistantes (`remotion` absent, `RouteContext` / `LayoutProps` non générés…).
  Comparaison triée sans numéros de ligne : **aucune erreur neuve** ; la branche en retire deux dans
  `tests/facecam/mesure-avant-apres.test.ts` (typage `ProcessEnv`). Aucune erreur dans `outils/mesures-facecam/**`.

## Mutations (toutes annulées ensuite, `git status` propre ; rien poussé sur le Studio)

| #   | Mutation dans `avant-apres.mjs`                               | Test(s) rougi(s)                                                                            |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| M1  | remettre `?? avant.dureeSec` sur `dureeApres`                 | « durée non rendue : durée et images « après » restent inconnues, avec alertes explicites » |
| M2  | `imagesApres = Math.round(dureeApres * FPS_REFERENCE)`        | 3 tests, dont « le nombre d'images après n'est jamais estimé »                              |
| M3  | `new Set()` au lieu de `new Set(["rapport"])`                 | « renomme une prise nommée « rapport » au lieu d'écraser la synthèse »                      |
| M4  | supprimer `return 3`                                          | « retourne un code non nul quand le rapport porte une alerte » + « code de sortie 3 … »     |
| M5  | supprimer la garde `if (dureeApres === null) alertes.push(…)` | « durée non rendue … »                                                                      |
| M6  | borne `alertes.length > 0` → `> 1`                            | « code de sortie 3 quand la durée est mesurée mais pas le nombre d'images « après » »       |

6 sur 6 rougissent : aucun trou trouvé sur les comportements ajoutés.

## Chaque comportement ajouté a un test dont le nom dit la promesse

- pas de repli sur la durée « avant » → « durée non rendue : durée et images « après » restent inconnues, avec alertes explicites » ;
- images jamais estimées → « le nombre d'images après n'est jamais estimé » (avec le contre-cas 601 repris tel quel) ;
- nom réservé → « renomme une prise nommée « rapport » au lieu d'écraser la synthèse » ;
- codes de sortie 0 / 3 / 4 / 5 → bloc « gardes de la ligne de commande et codes de sortie ».

Contrôle supplémentaire : le test « retourne un code non nul… » passe un vrai `STUDIO_ALIGNEUR_URL` sans faux client.
Vérifié par une sonde (retirée ensuite) : le manifeste n'a ni `depotImage`, ni `depotSon`, ni `depotsImages`, donc **aucune
route n'est appelée** et aucun appel réseau n'a lieu ; le code 3 vient des alertes de manifeste. Le test est déterministe.

## Remarques non bloquantes

- `docs/facecam/MESURE-PRISE-PARFAITE.md` dit que le nombre d'images « après » « n'est rendu par aucune route appelée »,
  alors que le code reprend `passe.resultat.images` si la passe le rend (et un test le couvre). Phrase à nuancer
  (« n'est rendu aujourd'hui par aucune route ; s'il l'est, il est repris tel quel »).
- Le `console.warn` du renommage `rapport` n'est vérifié par aucun test (c'est un message ; le renommage lui-même est testé).
- En **simulation**, les images « après » restent calculées en `durée × 25` (ligne ~574) : c'est voulu (valeurs simulées),
  et la doc ne promet « jamais estimé » qu'en réel.
