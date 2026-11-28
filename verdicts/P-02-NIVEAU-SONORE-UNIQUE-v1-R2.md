VERDICT A CORRIGER sha=bedaaf22 (R2) : studio-rendu/src/son/chaine.ts:198, la chaîne de mesure `loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json` réécrite par le diff n'est gardée par aucun test (mutations TP=${CIBLE_LUFS} et LRA=20→21 restent vertes sur 67 fichiers) ; ajouter un test qui fige cette chaîne littérale (ex. via le mock d'`executerAvecErreurs` de tests/cas-concret/rendu/sans-voix-son.test.ts, ou en l'extrayant en fonction pure de niveau-sonore.ts testée dans tests/rendu/niveau-sonore.test.ts)

# Relecture R2 indépendante — video/P-02-NIVEAU-SONORE-UNIQUE-v1

- Dépôt : studio-axion-ia-public, branche `origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1`.
- Tête vérifiée : `bedaaf2225fff756adffeef1741ac42afda9b346` (pas de « TÊTE CHANGÉE »).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.

## 1. Périmètre du diff

`git diff --stat origin/master...origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1` : 6 fichiers, +226 / −30.

| Fichier | Nature |
| --- | --- |
| `studio-rendu/src/operations/niveau-sonore.ts` (nouveau, 44 l.) | source unique : `CIBLE_LUFS`, `CRETE_DBTP`, `PLAGE_LRA`, `MARGES_PIC_AAC_DB`, `PREFIXE_FILTRE_LOUDNORM`, `cibleLoudnorm`, `filtreLoudnormMesure`, `filtreLoudnormFinal` |
| `studio-rendu/src/operations/facecam-v4.ts` | retire ses définitions, ré-exporte sous les anciens noms (`CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`…) |
| `studio-rendu/src/operations/mixage.ts` | défauts `-14` / `-1.5` → constantes |
| `studio-rendu/src/operations/nettoyage-audio.ts` | regex `FILTRE_PERMIS` et `findIndex` → `PREFIXE_FILTRE_LOUDNORM` |
| `studio-rendu/src/son/chaine.ts` | chaîne de mesure de `preparerSon` → gabarit `I=${CIBLE_LUFS}:TP=${CRETE_DBTP}:LRA=20` |
| `tests/rendu/niveau-sonore.test.ts` (nouveau, 159 l.) | littéraux de l'ancien code, cohérence avec `son.py`, garde « une seule source » |

Petit, cohérent avec le nom de la branche. Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.
Relu ligne à ligne : les chaînes produites sont identiques à l'ancien code (`${-14}` → `-14`, `${-1.5}` → `-1.5`, `"loudnorm="` sans métacaractère regex), `niveau-sonore.ts` n'importe rien (pas de cycle avec `son/chaine.ts`).

## 2. Tests et types

Installation : `pnpm install --frozen-lockfile` (racine) + `npm ci --ignore-scripts` dans `studio-rendu/` (sans lui, `tests/facecam-animee/son-v4.test.ts` ne se charge pas : `Cannot find package 'remotion'`).

- `npx vitest run tests/rendu/niveau-sonore.test.ts` : **10/10 verts**.
- 67 fichiers de tests qui importent un fichier touché (`grep -rlE "facecam-v4|mixage|nettoyage-audio|son/chaine|niveau-sonore" tests`) :
  branche **5 failed | 736 passed | 56 skipped** ; master (même liste moins le nouveau test) **5 failed**, les MÊMES 5 :
  `r0-connexions` ×3, `r45-relecture` (couleurs miniature), `briques/voix-maitre/mesure-v3` (empreinte). Échecs préexistants, sans lien avec le son. Aucun échec neuf.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=8192`, sinon OOM) : 77 lignes d'erreurs sur la branche, **identiques** à master (diff vide sur les lignes `error TS`). `studio-rendu` : `tsc --noEmit -p studio-rendu` sans erreur.

## 3. Mutations (toutes remises, `git status` propre ensuite)

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | `niveau-sonore.ts` `CRETE_DBTP - margeDb` → `+` | 🔴 tuée (8 tests : niveau-sonore, son-v4) |
| M2 | `mixage.ts` défaut `CIBLE_LUFS` → `-16` | 🔴 tuée (`r5-operations` « mixage : réglages bornés… ») |
| M3 | `nettoyage-audio.ts` `findIndex(startsWith)` → `!startsWith` (porte de bruit placée au mauvais endroit) | 🔴 tuée (`recette-voix`, `souffle-voix`) |
| M4 | `PREFIXE_FILTRE_LOUDNORM = "loudnorm:"` | 🔴 tuée (13 tests) |
| M5 | `PLAGE_LRA = 12` | 🔴 tuée (9 tests) |
| M8 | `linear=true` → `linear=false` | 🔴 tuée (8 tests) |
| M10 | `mixage.ts` défaut crête `CRETE_DBTP` → `-2` | 🔴 tuée (`r5-operations`) |
| **M7** | `chaine.ts:198` `TP=${CRETE_DBTP}` → `TP=${CIBLE_LUFS}` | 🟢 **SURVIT** sur les 67 fichiers |
| **M6'** | `chaine.ts:198` `LRA=20` → `LRA=21` | 🟢 **SURVIT** sur les 67 fichiers |
| M9 | `facecam-v4.ts` `sonConforme` : `<= PIC_VRAI_MAX_V4` → `<= CIBLE_LUFS_V4` | 🟢 survit — code NON modifié par le diff, trou préexistant (le seul test qui l'exerce demande ffmpeg réel et est sauté) ; signalé, non bloquant |

(M6 initial, `LRA=${PLAGE_LRA}`, ne compte pas : `PLAGE_LRA` n'est pas importé dans `chaine.ts`, il rougissait par `ReferenceError`, pas par la promesse.)

## 4. Ce qui bloque

`studio-rendu/src/son/chaine.ts:198` est une ligne **réécrite par ce diff**, et son commentaire promet « la mesure de la chaîne garde sa plage d'origine, inchangée octet pour octet ». Rien ne tient cette promesse :
la garde « une seule source » interdit seulement les littéraux `-14` / `-1.5` ; elle ne voit ni une constante échangée (M7, `TP=-14` en mesure) ni la plage changée (M6'). Le nouveau test fige les chaînes de `facecam-v4`, pas celle de `preparerSon`.

**À faire** : un test dont le nom dit la promesse, par exemple « preparerSon mesure avec loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json, octet pour octet » :
soit en réutilisant le mock d'`executerAvecErreurs` de `tests/cas-concret/rendu/sans-voix-son.test.ts` (le tableau `appels` capture déjà les arguments) et en vérifiant que l'argument `-af` de la première mesure se termine par ce littéral ;
soit en extrayant la chaîne en fonction pure de `niveau-sonore.ts` (ex. `filtreLoudnormMesureChaine()`), testée par littéral dans `tests/rendu/niveau-sonore.test.ts`.
Les deux mutations M7 et M6' doivent alors rougir.

## 5. Remarques non bloquantes

- La garde « une seule source » tolère `studio-rendu/src/controle-ffmpeg.ts:289` (`lufs: -14, creteVraieMaxDbtp: -1.5`) par liste blanche ; le commentaire du test l'assume (« devra importer les constantes à son tour »). À reprendre dans une fiche suivante.
- M9 (`sonConforme`) : trou préexistant, hors diff ; un test pur `sonConforme({ lufs: -14, creteVraieDbtp: -1.4 }) === false` le fermerait.
