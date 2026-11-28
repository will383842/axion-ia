VERDICT A CORRIGER sha=a0baa233 (R1) : tests/rendu/niveau-sonore.test.ts:23 ajouter un cas de marge non entière (ex. 0.14 → « TP=-1.64 ») qui fige l'arrondi `toFixed(2)` (mutation survivante) ; tests/rendu/niveau-sonore.test.ts:97 élargir CIBLE_EN_DUR pour attraper `-14.0` et `-1.50` (mutation `const X = -14.0` dans facecam-v4.ts survivante)

Relecteur R1 : exactitude, régressions, cas limites. Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.

## Tête

`origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1` = `a0baa23384dcfc72de17d8f2c66b7f366cec50a9`. Tête conforme.

## Périmètre du diff (`git diff --stat origin/master...`)

8 fichiers, +251 / −30 :

- `studio-rendu/src/operations/niveau-sonore.ts` (nouveau, 44 l.) : CIBLE_LUFS, CRETE_DBTP, PLAGE_LRA, MARGES_PIC_AAC_DB, PREFIXE_FILTRE_LOUDNORM, cibleLoudnorm, filtreLoudnormMesure/Final, MesureLoudnorm.
- `facecam-v4.ts` : les définitions sont retirées et réexportées sous les anciens noms (CIBLE_LUFS_V4, PIC_VRAI_MAX_V4, …). L'API publique est inchangée.
- `mixage.ts` : les valeurs par défaut de `reglagesMixage` lisent les constantes.
- `nettoyage-audio.ts` : la liste blanche des filtres et `findIndex` utilisent PREFIXE_FILTRE_LOUDNORM (même regex, même comportement).
- `son/chaine.ts` : la passe de mesure de `preparerSon` lit les constantes, LRA=20 est gardé en littéral.
- 3 fichiers de test.

Le diff reste petit et cohérent avec le nom de la branche. Il ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, et ne contient aucun secret.

## Tests lancés

- Fichiers touchés : `npx vitest run tests/rendu/niveau-sonore.test.ts tests/cas-concret/rendu/sans-voix-son.test.ts tests/tableau/raccords-2/recette-voix.test.ts` → 3 fichiers, 25 tests verts.
- Tests qui importent un module touché (44 fichiers, tout ce qui référence facecam-v4, mixage, nettoyage-audio, son/chaine ou niveau-sonore) : 430 verts, 2 rouges, 55 sautés. Les 2 rouges (`r45-relecture` couleurs de miniature, `mesure-v3` EMPREINTE) **échouent à l'identique sur origin/master**. Ils sont préexistants et étrangers au diff.
- `tests/facecam-animee/son-v4.test.ts` : 2 verts, 1 sauté. Il a fallu installer `studio-rendu/node_modules` (remotion). Le bloc ffmpeg est sauté car ffmpeg est absent du runner.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=6144`, sinon OOM) : 43 erreurs sur la branche contre 46 sur origin/master. Aucune erreur neuve : par fichier, l'ensemble de la branche est inclus dans celui de master, et aucune erreur ne porte sur un fichier touché. `studio-rendu` (`tsc -p studio-rendu`) : 0 erreur des deux côtés.

## Mutations (un test doit rougir)

| Mutation                                                            | Résultat                                                                                                   |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| PLAGE_LRA 11 → 12                                                   | tuée (niveau-sonore)                                                                                       |
| `,aresample=48000` retiré de la passe 2                             | tuée                                                                                                       |
| ordre des marges [2,1,…]                                            | tuée (niveau-sonore + son-v4)                                                                              |
| PREFIXE `loudnorm=` → `loudnorm:`                                   | tuée                                                                                                       |
| `chaine.ts` LRA=20 → 11                                             | tuée (sans-voix-son, nouveau test)                                                                         |
| `mixage.ts` défaut `-14` en dur                                     | tuée (« une seule source »)                                                                                |
| `mixage.ts` défaut → -13                                            | tuée (r5-operations)                                                                                       |
| liste blanche loudnorm élargie à `.+`                               | tuée (recette-voix, nouveau test d'injection)                                                              |
| `findIndex` du préfixe cassé (porte)                                | tuée (recette-voix)                                                                                        |
| `son.py` CIBLE_LUFS modifiée                                        | tuée (cohérence aligneur)                                                                                  |
| `const X = -14;` ajouté dans facecam-v4.ts                          | tuée (« une seule source »)                                                                                |
| **`+(CRETE_DBTP - margeDb).toFixed(2)` → `(CRETE_DBTP - margeDb)`** | **SURVIT**                                                                                                 |
| **`const X = -14.0;` ajouté dans facecam-v4.ts**                    | **SURVIT**                                                                                                 |
| `sonConforme` décalé d'1 LU                                         | survit ici, couvert seulement par le bloc ffmpeg de son-v4 (sauté sans ffmpeg). Préexistant, non bloquant. |

Contrôle de discrimination : avec le `mixage.ts` de master, « une seule source » rougit bien sur `mixage.ts:50` et `:51`. Le test mord donc sur l'ancien code.

## À corriger

1. **`tests/rendu/niveau-sonore.test.ts:23` (tableau CAS).** Le fichier promet « octet pour octet, y compris avec des marges de crête différentes ». Pourtant aucune marge du tableau (1, 2, 4.5, 0.25, 5) ne produit d'erreur flottante : la seule arithmétique du module, l'arrondi `toFixed(2)`, n'est donc pas figée. Sans lui, la marge 0.14 donne `TP=-1.6400000000000001` au lieu de `TP=-1.64`. Correction : ajouter `{ marge: 0.14, mesure: "loudnorm=I=-14:TP=-1.64:LRA=11:print_format=json", final: "loudnorm=I=-14:TP=-1.64:LRA=11:measured_I=…" }`. Autres valeurs possibles : 0.36 → -1.86, 0.53 → -2.03.
2. **`tests/rendu/niveau-sonore.test.ts:97` (CIBLE_EN_DUR).** Le lookahead `(?![.\d])` exclut tout littéral suivi d'un point, si bien que `-14.0` et `-1.50` échappent au balayage « une seule source ». Correction : accepter des zéros décimaux, par exemple `/(^|[^\w.])(?:-14(?:\.0+)?|-1\.50*)(?![.\d])/`, puis ajouter un mini-cas qui prouve que la regex attrape `-14`, `-14.0` et `-1.50` mais pas `-1.55` ni `1e-14`.

## Remarques non bloquantes

- `controle-ffmpeg.ts` est exempté en bloc du balayage, alors qu'il transmet `lufs: -14, creteVraieMaxDbtp: -1.5` à `preparerSon` (l. 289). L'exemption est assumée et commentée (« devra importer les constantes à son tour »). Une exemption par fichier masquerait toutefois un futur littéral ailleurs dans ce même fichier : une exemption par ligne serait plus sûre.
- `son/chaine.ts` garde `LRA=20` en littéral. C'est volontaire et commenté, et c'est figé par le nouveau test sans-voix-son. Correct.
- Le test d'injection `loudnorm=I=-14,amovie=x` passe grâce au refus d'`amovie` après le découpage sur la virgule, pas grâce à la forme `loudnorm=`. C'est acceptable, puisque le résultat est bien un refus.
