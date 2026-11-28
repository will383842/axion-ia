VERDICT OK sha=802e13e8 (R2) — 7 fichiers (niveau-sonore.ts neuf, facecam-v4/mixage/nettoyage-audio/chaine + 2 tests), 44 fichiers de tests liés lancés (430 verts, 2 rouges déjà rouges sur master), tsc 0 erreur, 10 mutations sur 10 tuées

# Relecture R2 indépendante — video/P-02-NIVEAU-SONORE-UNIQUE-v1

- Dépôt : will383842/studio-axion-ia-public, tête vérifiée `802e13e86275a68db211b49f55a08718fda39eae` (tête inchangée).
- Base : `origin/master`, diff `origin/master...origin/video/P-02-NIVEAU-SONORE-UNIQUE-v1`, 3 commits.
- Lecture seule : aucun code du Studio modifié ni poussé ; toutes les mutations ont été annulées (`git status` propre après coup).

## Diff (7 fichiers, +236 / −30)

| Fichier                                               | Rôle                                                                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `studio-rendu/src/operations/niveau-sonore.ts` (neuf) | Source unique : `CIBLE_LUFS=-14`, `CRETE_DBTP=-1.5`, `PLAGE_LRA=11`, `MARGES_PIC_AAC_DB`, `PREFIXE_FILTRE_LOUDNORM`, `cibleLoudnorm`, passes 1 et 2                           |
| `studio-rendu/src/operations/facecam-v4.ts`           | Supprime ses définitions locales et réexporte sous les anciens noms (`CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`…) : API publique inchangée                                            |
| `studio-rendu/src/operations/mixage.ts`               | Valeurs par défaut `lufs` / `creteVraieMaxDbtp` lues dans le module (bornes inchangées)                                                                                       |
| `studio-rendu/src/operations/nettoyage-audio.ts`      | `FILTRE_PERMIS` et la position de la porte de bruit utilisent le préfixe partagé ; regex équivalente (préfixe sans métacaractère)                                             |
| `studio-rendu/src/son/chaine.ts`                      | Passe de mesure de `preparerSon` : I/TP lus dans le module, `LRA=20` gardé littéral et commenté (ce n'est pas `PLAGE_LRA`)                                                    |
| `tests/rendu/niveau-sonore.test.ts` (neuf)            | Chaînes recopiées de l'ancien code pour 5 marges, réexport v4, cohérence avec `studio-aligneur/aligneur/son.py`, garde « aucune cible en dur ailleurs dans studio-rendu/src » |
| `tests/cas-concret/rendu/sans-voix-son.test.ts`       | Fige l'argument `-af` exact de la passe de mesure de `preparerSon`                                                                                                            |

Petit, cohérent avec le nom de la branche, refactorisation pure. Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json` ; aucun secret dans le diff.

## Tests lancés

- Installation : `pnpm install --frozen-lockfile` (racine) + `npm ci --ignore-scripts` dans `studio-rendu/` (`remotion` est nécessaire pour importer `facecam-v4.ts` dans `tests/facecam-animee/son-v4.test.ts`).
- `npx vitest run` sur les **44 fichiers de tests** qui importent un fichier touché : **430 verts, 56 ignorés, 2 rouges**.
- Les 2 rouges **sont déjà rouges sur `origin/master`**, testés à l'identique, et sans lien avec le diff :
  - `tests/r45-relecture.test.ts` (couleurs de la miniature et `globals.css`) ;
  - `tests/briques/voix-maitre/mesure-v3.test.ts` (empreinte de prise figée).
- `npx tsc --noEmit -p .` (racine) : **0 erreur**. `npx tsc --noEmit -p studio-rendu` : **0 erreur**.

## Promesses et tests qui les nomment

- Chaînes identiques octet pour octet (passe 1 et passe 2, 5 marges, marge par défaut) → « marge $marge dB : passe 1 (mesure) et passe 2 (gain), octet pour octet » et « sans marge explicite, la première marge de la liste s'applique ».
- API v4 inchangée → « marge par défaut et marge explicite : mêmes chaînes que le module ».
- Mesure de `preparerSon` inchangée (LRA=20) → « la passe de mesure de preparerSon garde exactement loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json ».
- Source unique → « la cible sonore n'est écrite en dur nulle part ailleurs dans studio-rendu/src ».
- Cohérence avec l'aligneur Python → « son.py vise la même cible et la même crête que le module » (`son.py` : `CIBLE_LUFS = -14.0`, `CRETE_DBTP = -1.5`).

## Mutations (10, toutes tuées ; code remis à chaque fois)

Suite lancée à chaque mutation : niveau-sonore, sans-voix-son, son-v4, r5-operations, m4-studio-rendu, r45-securite, raccords-2/recette-voix, montage-avocat-son.

| #   | Mutation                                                            | Résultat                             |
| --- | ------------------------------------------------------------------- | ------------------------------------ |
| M1  | `CIBLE_LUFS = -14` → `-13`                                          | 12 rouges                            |
| M2  | `CRETE_DBTP - margeDb` → `+ margeDb`                                | 8 rouges                             |
| M3  | `chaine.ts` : `LRA=20` → `LRA=11`                                   | 1 rouge                              |
| M4  | `mixage.ts` : remet `-14` en dur comme valeur par défaut            | 1 rouge (garde « une seule source ») |
| M5  | `PREFIXE_FILTRE_LOUDNORM` `"loudnorm="` → `"loudnorm:"`             | 9 rouges                             |
| M6  | `FILTRE_PERMIS` : retrait de l'alternative `loudnorm`               | 1 rouge                              |
| M7  | Passe 2 : suppression de `:linear=true`                             | 8 rouges                             |
| M8  | Marge par défaut de la passe 1 : `MARGES_PIC_AAC_DB[0]` → `[1]`     | 3 rouges                             |
| M9  | Porte de bruit : `findIndex(startsWith(PREFIXE…))` ne trouve jamais | 1 rouge                              |
| M10 | `CRETE_DBTP = -1.5` → `-1`                                          | 12 rouges                            |

## Remarques (non bloquantes)

- La garde exempte `studio-rendu/src/controle-ffmpeg.ts:289`, qui passe encore `lufs: -14, creteVraieMaxDbtp: -1.5` en dur à `preparerSon`. L'exemption est nommée et justifiée dans le test (harnais de diagnostic qui transmet la cible sans la définir). Une fiche suivante pourrait lui faire importer les constantes, puis retirer l'exemption.
- `tests/facecam-animee/son-v4.test.ts` ne s'importe pas sans les dépendances de `studio-rendu/` : un relecteur qui n'installe que la racine voit un faux rouge, sur master comme sur la branche.
