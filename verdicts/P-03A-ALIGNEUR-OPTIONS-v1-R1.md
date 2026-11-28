VERDICT A CORRIGER sha=69eb35c5 (R1) : studio-aligneur/aligneur/image.py:855 et :975 — `controles_machine` (appelée l.767) et `decalage_synchro` comptent encore en images de 25 i/s alors que le montage est à `cadence` : passer la cadence (`controles_machine(..., images_par_sec=cadence)` → seuil `imagesIsolees` et `synchro.images`) et ajouter un test nommé « contrôles à 30 i/s comptent en images de 30 ».

# Relecture R1 — video/P-03A-ALIGNEUR-OPTIONS-v1

- Tête vérifiée : `69eb35c538f931951ff2d769640219d258e06c63` (pas de « TÊTE CHANGÉE »).
- Aucune fiche fournie (dépôt des plans privé) : le diff est jugé seul.

## Périmètre du diff

`git diff --stat origin/master...origin/video/P-03A-ALIGNEUR-OPTIONS-v1` :

```
studio-aligneur/aligneur/image.py          |  88 +++--
studio-aligneur/aligneur/media.py          |   8 +-
studio-aligneur/aligneur/son.py            |  47 ++-
studio-aligneur/tests/test_p03a_options.py | 534 +++++++++++++++++++++++++++++
```

- Petit, cohérent avec le nom de branche (options de l'aligneur : `imagesParSec` sur `/image`, `normaliser` sur `/son`).
- Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret.
- Aucun test existant modifié ; `master` n'a pas touché `studio-aligneur/` depuis la base de fusion ; `git merge-tree` : fusion propre sur la tête de `master`.
- Aucun appelant TypeScript n'envoie encore `imagesParSec` / `normaliser` (grep `src/`) : options dormantes, sans effet en production tant qu'un lot d'orchestration ne les câble pas. Rien ne repasse donc `imagesParSec` de la passe vers le cadrage hors des tests : à porter par le lot suivant.

## Tests lancés

Environnement : Python 3.14, venv avec numpy 2.5.5 (sinon les classes d'exécutants sont `skip` : sans numpy, seuls les tests purs tournent).

- `python -m unittest tests.test_p03a_options -v` → **21 tests, OK, 0 skip**.
- `python -m unittest discover -s tests -t .` (toute la suite de l'aligneur) → **121 tests, OK (29 skip, déjà présents : torch/mediapipe/ffmpeg absents)**.
- `npx tsc --noEmit -p .` (après `pnpm install --frozen-lockfile`) : 157 erreurs sur la branche, **157 sur `origin/master`**, mêmes erreurs (écarts = numéros de ligne et ordre d'unions, dus à l'avance de `master`) → **aucune erreur neuve**. Aucun fichier TS touché.
- `npx vitest` : sans objet (aucun fichier TS/JS touché).

## Mutations (12/12 tuées par `tests.test_p03a_options`)

| Mutation                                                | Résultat        |
| ------------------------------------------------------- | --------------- |
| `chaine_pro` mesure loudnorm même si `normaliser=False` | tuée (2 échecs) |
| `executer_son` ne transmet pas `normaliser`             | tuée            |
| morceau de décor sans `fps={cadence},`                  | tuée            |
| cadrage `-g` remis à 25                                 | tuée (3)        |
| `pieces_du_plan` appelée sans cadence                   | tuée            |
| preroll calculé à 25                                    | tuée            |
| `t` de la passe calculé à 25                            | tuée            |
| borne max 60 → 61                                       | tuée            |
| `dureeSec` du cadrage `/ 25`                            | tuée            |
| progression `n % 25`                                    | tuée            |
| `normaliser` accepte 0/1                                | tuée            |
| fenêtre des mesures `1/25`                              | tuée            |

## Promesses et tests nommés

| Promesse                                                                                               | Test                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `imagesParSec` absent → commande d'encodeur identique à avant                                          | `ImagesParSec.test_absente_garde_la_ligne_de_commande_d_origine`                                                                                              |
| 30 → préparation et encodeur à 30                                                                      | `test_30_regle_la_preparation_et_l_encodeur_sur_30`, `PasseExecuteeImagesParSec.test_30_regle_la_passe_et_est_rendu_dans_le_resultat`                         |
| bornes 12/60, refus des invalides (bool, str, float, hors bornes)                                      | `test_bornes_12_et_60_acceptees`, `test_valeur_invalide_refusee`                                                                                              |
| boucle image par image à 30, preroll non écrit                                                         | `PasseEcritLesTranchesALaCadence.test_30_ecrit_chaque_tranche_a_30_sans_les_images_de_preroll`                                                                |
| `normaliser=false` retire mesure ET passe finale loudnorm                                              | `test_faux_retire_tout_loudnorm`, `SonExecuteNormaliser.test_faux_ne_lance_aucune_passe_loudnorm`, `ChaineProNormaliser.test_faux_ni_mesure_ni_normalisation` |
| `normaliser` absent → comportement d'origine                                                           | `NormaliserLeSon.test_absente_garde_la_ligne_de_commande_d_origine`, `SonExecuteNormaliser.test_absent_lance_la_mesure_et_la_passe_finale`                    |
| cadrage suit la cadence de la passe ; décor 25 i/s ramené ; secours `preparer` ; cadence invalide → 25 | `CadrageSuitLaCadenceDeLaPasse.*`, `CadrageDecorEtSecours.*`                                                                                                  |

## Ce qui est à corriger

Le commit promet que l'étape « cadrage » travaille à la cadence RÉELLE de la passe ; c'est vrai pour la découpe, le GOP et `dureeSec`, mais **pas pour les contrôles machine rendus dans le même résultat** :

1. `studio-aligneur/aligneur/image.py:855` — `isolees = [... (finSec - debutSec) * IMAGES_PAR_SEC < 3]` : le seuil « image isolée » reste à 3 images de 25 i/s (0,12 s). À 30 i/s, un plan de 0,10 s (3 images réelles) est déclaré isolé à tort ; à 12 i/s, un plan de 2 images réelles (0,17 s) n'est plus signalé.
2. `studio-aligneur/aligneur/image.py:975` — `decalage_synchro` rend `"images": round(total * IMAGES_PAR_SEC)` : à 30 i/s, le décalage de synchro est exprimé dans une unité fausse (−17 %), lu tel quel par les contrôles avant Claude.
3. (Sans effet de mesure, à aligner par cohérence) `image.py:1015` — `mesurer_visage_montage` relit le montage avec `fps=25` : simple rééchantillonnage pour prendre une image, résultat juste.

À faire : ajouter un paramètre `images_par_sec` à `controles_machine` (et à `decalage_synchro`), le passer depuis `executer_cadrage` (l.767, `cadence`), défaut `IMAGES_PAR_SEC` pour garder la commande d'origine ; tests nommés, p. ex. « `test_controles_a_30_comptent_les_images_isolees_a_30` » et « `test_synchro_a_30_rend_le_decalage_en_images_de_30` », plus un test « absent → seuil d'origine à 25 ».

Le reste du diff est juste, ciblé et bien prouvé (12 mutations sur 12 tuées).
