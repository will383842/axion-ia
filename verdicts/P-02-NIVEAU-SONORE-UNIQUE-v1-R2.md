VERDICT OK sha=a0baa233 (R2) — 8 fichiers (niveau-sonore.ts neuf + facecam-v4/mixage/nettoyage-audio/chaine + 3 tests), 44 fichiers de tests liés lancés (aucun échec neuf vs master), tsc sans erreur neuve, 8 mutations toutes rouges

# Relecture R2 indépendante — video/P-02-NIVEAU-SONORE-UNIQUE-v1

- Dépôt : `will383842/studio-axion-ia-public`, branche `video/P-02-NIVEAU-SONORE-UNIQUE-v1`
- Tête vérifiée : `a0baa23384dcfc72de17d8f2c66b7f366cec50a9` (attendu `a0baa233` : **tête inchangée**)
- Base commune avec master : `5f43dbf5d` ; master a 25 commits d'avance, **aucun** ne touche les fichiers du diff ni `studio-aligneur/aligneur/son.py` (`git diff --stat HEAD...origin/master -- …` vide).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.

## 1. Périmètre du diff

```
studio-rendu/src/operations/facecam-v4.ts      |  36 ++----
studio-rendu/src/operations/mixage.ts          |   5 +-
studio-rendu/src/operations/nettoyage-audio.ts |   7 +-
studio-rendu/src/operations/niveau-sonore.ts   |  44 +++++++ (neuf)
studio-rendu/src/son/chaine.ts                 |   5 +-
tests/cas-concret/rendu/sans-voix-son.test.ts  |  10 ++
tests/rendu/niveau-sonore.test.ts              | 163 +++++ (neuf)
tests/tableau/raccords-2/recette-voix.test.ts  |  11 ++
8 fichiers, +251 / -30
```

- Petit et cohérent avec le nom de la branche : la cible sonore (-14 LUFS, -1,5 dBTP, LRA 11, marges AAC) et les deux passes `loudnorm` sont regroupées dans une seule source (`niveau-sonore.ts`), les autres sites l'importent.
- Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`. Aucun secret.
- Refactorisation pure : `facecam-v4.ts` ré-exporte les mêmes noms publics (`CIBLE_LUFS_V4`, `PIC_VRAI_MAX_V4`, `MARGES_PIC_AAC_DB`, `filtreLoudnormMesure`, `filtreLoudnormFinal`, `MesureLoudnorm`) ; la regex `FILTRE_PERMIS` produit le même motif ; `chaine.ts` garde volontairement `LRA=20` (commentaire explicite, verrouillé par un test).

## 2. Tests lancés

Installation : `pnpm install --frozen-lockfile` (magasin local, `--ignore-scripts`) + `npm ci --ignore-scripts` dans `studio-rendu/` (nécessaire pour `remotion`).

`npx vitest run` sur les **44 fichiers** de `tests/` qui importent `facecam-v4`, `operations/mixage`, `nettoyage-audio`, `son/chaine` ou `niveau-sonore` :

- Branche : 40 fichiers OK, 2 ignorés, **2 en échec** — 432 tests OK, 56 ignorés, 2 en échec.
- Les 2 échecs (`tests/r45-relecture.test.ts` « couleurs de la miniature », `tests/briques/voix-maitre/mesure-v3.test.ts` « EMPREINTE de prise INCHANGÉE ») **échouent à l'identique sur `origin/master`** : préexistants, sans lien avec le son.
- Les 14 tests ajoutés passent tous, aucun n'est ignoré (contrôlé en `--reporter=verbose`).

`tsc --noEmit` :

- `studio-rendu` (`-p studio-rendu`) : 0 erreur.
- Racine (`-p .`, `--max-old-space-size=7000`) : 43 erreurs sur la branche contre 46 sur `origin/master` ; `diff` des lignes `error TS` : **aucune erreur propre à la branche** (les 3 de plus sont sur master, dans des fichiers que la branche ne touche pas).

## 3. Chaque comportement ajouté a son test, nommé par sa promesse

| Comportement                                                                                  | Test                                                                                                                                           |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Valeurs de cible uniques                                                                      | « cible -14 LUFS, crête -1,5 dBTP, plage de sonie 11 LU », « marges AAC figées : 1, 2, 3, 4 et 5 dB, dans cet ordre »                          |
| Deux passes octet pour octet (littéraux recopiés de l'ancien code, 5 marges dont 0,25 et 4,5) | « marge $marge dB : passe 1 (mesure) et passe 2 (gain), octet pour octet », « sans marge explicite, la première marge de la liste s'applique » |
| API v4 inchangée                                                                              | « facecam-v4 · le site v4 garde exactement les mêmes passes »                                                                                  |
| Cohérence avec l'aligneur Python                                                              | « son.py vise la même cible et la même crête que le module »                                                                                   |
| Une seule source                                                                              | « la cible sonore n'est écrite en dur nulle part ailleurs dans studio-rendu/src »                                                              |
| Mesure de `preparerSon` inchangée (LRA=20)                                                    | « la passe de mesure de preparerSon garde exactement loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json »                                         |
| Liste blanche `loudnorm=` toujours fermée                                                     | « un filtre loudnorm= porteur d'injection est refusé »                                                                                         |

## 4. Mutations (toutes remises, `git status` propre après chacune)

Lancées sur `niveau-sonore.test.ts`, `sans-voix-son.test.ts`, `recette-voix.test.ts`, `r5-operations.test.ts` :

| #   | Mutation                                                             | Résultat                              |
| --- | -------------------------------------------------------------------- | ------------------------------------- |
| M1  | `CIBLE_LUFS = -14` → `-13` (borne)                                   | 11 tests rouges                       |
| M2  | ancre `$` retirée de `FILTRE_PERMIS` (garde supprimée)               | 1 rouge (injection)                   |
| M3  | `chaine.ts` `LRA=20` → `LRA=11`                                      | 1 rouge (passe de mesure preparerSon) |
| M4  | `+(…).toFixed(2)` → `(…).toFixed(2)` dans `cibleLoudnorm`            | 6 rouges                              |
| M5  | marge par défaut de la passe 1 : `MARGES_PIC_AAC_DB[0]` → `[1]`      | 2 rouges                              |
| M6  | littéral `-14` réintroduit dans `mixage.ts`                          | 1 rouge (une seule source)            |
| M7  | crête par défaut du mixage = `CIBLE_LUFS` (inversion des constantes) | 1 rouge (`r5-operations`)             |
| M8  | `PREFIXE_FILTRE_LOUDNORM = "loudnorm"` (sans `=`)                    | 7 rouges                              |

8/8 mutations détectées : aucun trou.

## 5. Remarques (non bloquantes)

- `studio-rendu/src/controle-ffmpeg.ts:289` garde `lufs: -14, creteVraieMaxDbtp: -1.5` en dur ; le test « une seule source » l'exempte explicitement (harnais de diagnostic hors périmètre). À migrer vers `CIBLE_LUFS`/`CRETE_DBTP` dans une fiche ultérieure, puis retirer l'exemption.
- La branche a 25 commits de retard sur master, sans recouvrement avec ses fichiers.
