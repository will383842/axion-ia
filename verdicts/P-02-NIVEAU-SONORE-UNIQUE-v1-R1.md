VERDICT OK sha=838b15ba (R1) — 8 fichiers (niveau-sonore.ts neuf + facecam-v4/mixage/nettoyage-audio/chaine + 3 tests), 42 fichiers de test dépendants lancés (seuls 2 échecs, identiques sur master), tsc sans erreur neuve, 14 mutations : 13 tuées, 1 équivalente.

# Relecture R1 — video/P-02-NIVEAU-SONORE-UNIQUE-v1

- Tête vérifiée : `838b15ba3bb4b1e96df233ecfae2df36feaac0e9` (inchangée).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.
- Dépendances : `pnpm install --frozen-lockfile` à la racine (magasin local, le magasin partagé est en lecture seule) + `npm ci --ignore-scripts` dans `studio-rendu/` (sans lui, `remotion` manque et `tests/facecam-animee/son-v4.test.ts` ne se charge pas).

## Périmètre du diff

`git diff --stat origin/master...838b15ba` : 8 fichiers, +263 / −30.

- `studio-rendu/src/operations/niveau-sonore.ts` (nouveau, 44 lignes) : `CIBLE_LUFS`, `CRETE_DBTP`, `PLAGE_LRA`, `MARGES_PIC_AAC_DB`, `PREFIXE_FILTRE_LOUDNORM`, `cibleLoudnorm`, `filtreLoudnormMesure`, `filtreLoudnormFinal`, `MesureLoudnorm`. Le module n'importe rien, donc aucun cycle avec `son/chaine.ts` ni `mixage.ts`.
- `facecam-v4.ts` : la définition déménage, les noms v4 (`CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`, `MARGES_PIC_AAC_DB`, `filtreLoudnorm*`, `MesureLoudnorm`) sont réexportés, donc l'API publique ne change pas.
- `mixage.ts` : valeurs par défaut `CIBLE_LUFS` / `CRETE_DBTP`, bornes inchangées.
- `nettoyage-audio.ts` : la liste blanche des filtres et `findIndex` utilisent `PREFIXE_FILTRE_LOUDNORM`. Le préfixe n'a aucun métacaractère regex, donc la regex reste équivalente.
- `son/chaine.ts` : la passe de mesure lit la cible et la crête du module. `LRA=20` reste écrit en dur, et un commentaire explique pourquoi.
- Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, ni aucun secret. Le diff est petit et correspond au nom de la branche.

## Tests lancés

- Fichiers touchés : `tests/rendu/niveau-sonore.test.ts`, `tests/cas-concret/rendu/sans-voix-son.test.ts`, `tests/tableau/raccords-2/recette-voix.test.ts`. Résultat : **3 fichiers, 27 tests, tous verts**.
- Les 44 fichiers de test qui importent `facecam-v4`, `mixage`, `nettoyage-audio`, `son/chaine` ou `niveau-sonore` : **40 fichiers verts, 2 en échec, 2 ignorés (skipped) ; 434 tests verts, 56 ignorés, 2 en échec**. Les 2 échecs existent déjà sur `origin/master` (vérifié en les relançant sur master) et n'ont aucun rapport avec cette branche :
  - `tests/r45-relecture.test.ts` › couleurs de la miniature = jetons du studio ;
  - `tests/briques/voix-maitre/mesure-v3.test.ts` › EMPREINTE de prise INCHANGÉE.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=12000`, sinon le processus manque de mémoire) : 43 erreurs sur la branche contre 46 sur `origin/master`. **Aucune erreur neuve** : chaque erreur de la branche existe sur master. Les seules lignes qui diffèrent sont deux messages identiques dont l'ordre d'affichage des unions de types a changé.

## Une promesse, un test nommé

| Promesse                                                                                               | Test                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cible -14 LUFS, crête -1,5 dBTP, LRA 11                                                                | `niveau sonore · constantes › cible -14 LUFS, crête -1,5 dBTP, plage de sonie 11 LU`                                                                                                 |
| Marges AAC 1..5 dans l'ordre                                                                           | `› marges AAC figées : 1, 2, 3, 4 et 5 dB, dans cet ordre`                                                                                                                           |
| Les deux passes restent identiques à l'ancien code, octet pour octet, y compris l'arrondi `toFixed(2)` | `› marge $marge dB : passe 1 (mesure) et passe 2 (gain), octet pour octet` (7 cas, chaînes écrites en littéral) + `› sans marge explicite, la première marge de la liste s'applique` |
| Les noms v4 donnent les mêmes chaînes                                                                  | `facecam-v4 · le site v4 garde exactement les mêmes passes`                                                                                                                          |
| Mêmes valeurs que l'aligneur Python                                                                    | `› son.py vise la même cible et la même crête que le module` (`CIBLE_LUFS = -14.0`, `CRETE_DBTP = -1.5` lus dans `studio-aligneur/aligneur/son.py`)                                  |
| Une seule source dans `studio-rendu/src`                                                               | `› la cible sonore n'est écrite en dur nulle part ailleurs dans studio-rendu/src`                                                                                                    |
| La passe de mesure de `preparerSon` ne change pas d'un octet (LRA=20)                                  | `la passe de mesure de preparerSon garde exactement loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json` (test de master, élargi)                                                        |
| La liste blanche `loudnorm=` refuse toujours les injections                                            | `un filtre loudnorm= porteur d'injection est refusé` (test de master, élargi)                                                                                                        |
| Valeurs par défaut du mixage inchangées                                                                | `tests/r5-operations.test.ts:35` (test existant sur master, toujours vert)                                                                                                           |

## Mutations (une à la fois, code restauré après chacune)

Tests lancés à chaque fois : les 3 fichiers touchés + `tests/r5-operations.test.ts`.

| #   | Mutation                                                        | Tests en échec            |
| --- | --------------------------------------------------------------- | ------------------------- |
| M1  | `PLAGE_LRA = 12`                                                | 10                        |
| M2  | `toFixed(1)`                                                    | 3                         |
| M3  | `CIBLE_LUFS = -13`                                              | 13                        |
| M4  | `CRETE_DBTP = -1`                                               | 13                        |
| M5  | marges `[2,3,4,5]`                                              | 3                         |
| M6  | `,aresample=48000` retiré de la passe 2                         | 9                         |
| M7  | préfixe `"loudnorm"` sans `=`                                   | 9                         |
| M8  | `chaine.ts` : `LRA=${PLAGE_LRA}`                                | 2                         |
| M9  | `chaine.ts` : `TP=-2`                                           | 1                         |
| M10 | `mixage.ts` : `CIBLE_LUFS + 1`                                  | 1                         |
| M11 | `mixage.ts` : `-14` réécrit en dur (garde « une seule source ») | 1                         |
| M12 | virgule admise dans la classe `loudnorm` de la regex            | 0 — **mutant équivalent** |
| M13 | regex sans ancre `^`                                            | 1                         |
| M14 | réexport v4 cassé                                               | 1                         |

M12 est équivalent : la recette est découpée sur les virgules avant que la regex ne s'applique, donc aucune virgule n'atteint jamais la classe. Le cas `loudnorm=I=-14,amovie=x` est quand même refusé, par le segment `amovie=x`.

## Remarques non bloquantes

1. `tests/rendu/niveau-sonore.test.ts` exempte **tout** le fichier `studio-rendu/src/controle-ffmpeg.ts` (l. 289 : `lufs: -14, creteVraieMaxDbtp: -1.5`). Un nouveau littéral ajouté dans ce fichier passerait sans être vu. Le commentaire du test annonce qu'il devra importer les constantes ; à faire dans une fiche suivante.
2. Le test sur `sans-voix-son` ne fige que la première passe de mesure (son brut). Les passes suivantes passent par la même fonction `mesureLoud` : le risque est nul aujourd'hui.
3. `son/chaine.ts` importe maintenant depuis `operations/`, à contre-sens de l'habitude. Pas de cycle, car `niveau-sonore.ts` n'importe rien.
4. Hors périmètre, déjà présent sur master : les deux tests rouges cités plus haut et les 46 erreurs `tsc` de master.
