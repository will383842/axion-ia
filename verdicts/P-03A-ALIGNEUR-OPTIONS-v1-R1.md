VERDICT A CORRIGER sha=18c83ca4 (R1) : studio-aligneur/aligneur/image.py:735-737 (executer_cadrage, branche décor) — à imagesParSec≠25 les morceaux de décor (encodés à 25 i/s, decor.py:59/71/106 « ips »: 25) sont lus avec `-frames:v` compté à la cadence de la passe et sans filtre `fps` : ajouter `fps={cadence}` en tête de `filtre_prep` pour ces pièces (ou refuser décor + cadence≠25) et le prouver par un test nommé ; ajouter aussi un test de la branche `preparer` à 30 i/s.

## Contexte

- Tête vérifiée : `18c83ca490f23ccb03e8db4999de499167c10f34` (attendu 18c83ca4) — pas de changement de tête.
- Aucune fiche fournie (dépôt des plans privé) : jugement sur le diff seul.
- Diff `origin/master...origin/video/P-03A-ALIGNEUR-OPTIONS-v1` : 4 fichiers, +460/−38, tous sous `studio-aligneur/`
  (`aligneur/image.py`, `aligneur/media.py`, `aligneur/son.py`, `tests/test_p03a_options.py`). Rien sous `.github/**`,
  `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Taille et périmètre cohérents avec le
  nom de la branche (deux options facultatives de l'aligneur : `imagesParSec` pour `/image`, `normaliser` pour `/son`).

## Ce qui a été lancé

- Le module est en **Python** : `npx vitest` ne le couvre pas. Tests lancés avec `python -m unittest` (Python 3.14,
  numpy 2.5 installé dans un venv jetable, **sinon les 9 tests des exécutants sautent** à cause de `skipUnless(numpy)`).
  - `tests.test_p03a_options` : **16/16 OK**.
  - Suite complète `unittest discover -s tests` : branche **116 OK (29 sautés)**, master **100 OK (29 sautés)** — aucune
    régression, mêmes sauts (dépendances lourdes absentes : torch, mediapipe, ffmpeg).
- `npx tsc --noEmit -p .` (pnpm install --frozen-lockfile, 6 Go de tas) : **157 erreurs sur la branche, 157 identiques
  sur master** (`remotion` introuvable dans `docs/…/prototypes`, etc.) — aucune erreur neuve ; le diff ne touche aucun
  fichier TS.

## Mutations (14, sur le code de la branche, restaurées après chaque essai)

Tuées (11) :

- encodeur appelé sans `cadence` dans `executer_passe` ; préparation de la passe sans `images_par_sec` ; clé
  `imagesParSec` retirée du résultat de la passe ; borne haute 60 → 61 ; cadrage forcé à 25 ; `-g` du cadrage à 25 ;
  progression `n % IMAGES_PAR_SEC` ; `chaine_pro` mesure toujours ; `executer_son` ne transmet pas `normaliser` ;
  contrôle de type de `normaliser` retiré ; `filtre_preparation` ignore `images_par_sec`.

Survivantes (3) :

1. `isinstance(valeur, bool)` retiré de `images_par_sec` — **équivalente** (True/False valent 1/0, hors bornes 12-60) :
   sans conséquence.
2. `pieces_du_plan(debut, images, decor[0], cadence)` → sans `cadence` dans `executer_cadrage` — **aucun test du cadrage
   avec décor à une cadence ≠ 25**. Voir défaut 1.
3. `prep = filtre_preparation(sonde, images_par_sec=cadence)` → sans cadence dans la branche `preparer` (secours) de
   `executer_cadrage` — **aucun test de `preparer=True` à 30 i/s** : le comportement est ajouté sans test qui le nomme.

## Défauts

### 1. (bloquant) Cadrage avec décor à imagesParSec≠25 : décor lu 1,2× trop long, cadences mélangées

`executer_cadrage` (image.py ~720-745) compte désormais les images à `cadence`, y compris pour les pièces lues dans un
morceau de décor (`m is not None`), où `filtre_prep = ""`. Or les morceaux de décor sont produits par `decor.py`
toujours à 25 i/s (`-r 25` à l'extraction, `fps=25` au repos, résultat `"ips": 25`). Preuve par simulation (doubles des
tests de la branche, aucun FFmpeg, aucun fichier du Studio modifié) : plan de 1 s entièrement sous décor →

```
25 i/s : -frames:v 25, -vf crop=…   (1,00 s de décor)
30 i/s : -frames:v 30, -vf crop=…   (30 images d'un fichier à 25 i/s = 1,20 s de décor, sans fps=)
```

Conséquences à 30 i/s : le passage retouché dérive de 20 % par rapport au son monté (bouche désynchronisée), et la
concaténation `-c copy` assemble des morceaux à 30 i/s (prise) et à 25 i/s (décor). Le commentaire de la branche
promet pourtant « l'étape cadrage lit l'intermédiaire à la cadence RÉELLE de la passe ».

À faire : pour les pièces décor, `filtre_prep = f"fps={cadence}:start_time=0,"` (ou refuser explicitement
`decor` quand `cadence != IMAGES_PAR_SEC`), puis un test nommé du type
`test_decor_a_30_est_reechantillonne_a_30` qui vérifie `-frames:v` ET la présence de `fps=30` sur la pièce décor (ce test
tuera aussi la mutation survivante n° 2).

### 2. (bloquant, test manquant) Branche `preparer` à 30 i/s non prouvée

La branche de secours `preparer=True` reçoit `images_par_sec=cadence` (comportement ajouté par le diff) sans test.
Ajouter `test_preparer_a_30_prepare_la_prise_a_30` (filtre `fps=30:start_time=0` dans `-vf`, `-ss` et `-frames:v` à 30).

### 3. (mineur, à trancher) Restes à 25 i/s dans le cadrage

- `controles_machine` : `imagesIsolees` compte encore en images à 25 (`* IMAGES_PAR_SEC < 3`, image.py ~852), et le
  champ `synchro.images` (~972) est exprimé en images de 25 i/s alors que le montage est à 30. Soit passer la cadence,
  soit documenter que ces champs sont en « images de 25 i/s ».
- Cadrage : une valeur `imagesParSec` invalide retombe **en silence** sur 25 (image.py:697-699), alors que la passe la
  refuse (`ErreurTravail("refuse")`). Si la passe a tourné à 30 et que l'orchestrateur transmet une valeur abîmée, le
  cadrage lit un intermédiaire à 30 comme du 25 sans rien dire. Préférer le refus (ou au minimum un test qui fixe ce
  repli voulu).

### Hors périmètre (information)

- Aucun appelant côté TS (`studio-rendu`, orchestrateur) n'envoie encore `imagesParSec` ni `normaliser`, ni ne recopie
  `imagesParSec` du résultat de la passe vers les paramètres du cadrage : les options sont inertes en production tant
  qu'une PR suivante ne les câble pas. Comportement par défaut intact (prouvé par les tests « absente garde la ligne de
  commande d'origine », comparaison à la commande exacte d'avant).

## Promesses du diff et test qui les prouve

| Promesse                                              | Test nommé                                                                                                                                                                    | État                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| imagesParSec absent → 25, commande encodeur identique | `ImagesParSec.test_absente_garde_la_ligne_de_commande_d_origine`                                                                                                              | ✅                      |
| imagesParSec=30 → préparation + encodeur à 30         | `ImagesParSec.test_30_…`, `PasseExecuteeImagesParSec.test_30_regle_la_passe_et_est_rendu_dans_le_resultat`                                                                    | ✅                      |
| bornes 12/60, refus du reste                          | `test_bornes_12_et_60_acceptees`, `test_valeur_invalide_refusee`                                                                                                              | ✅                      |
| cadence rendue dans le résultat de la passe           | `PasseExecuteeImagesParSec.*`                                                                                                                                                 | ✅                      |
| cadrage suit la cadence (prise)                       | `CadrageSuitLaCadenceDeLaPasse.test_apres_une_passe_a_30_utilise_30` / `test_sans_cle_reste_le_25_d_origine`                                                                  | ✅                      |
| cadrage suit la cadence (décor)                       | —                                                                                                                                                                             | ❌ faux à 30 (défaut 1) |
| cadrage `preparer` suit la cadence                    | —                                                                                                                                                                             | ❌ non testé (défaut 2) |
| normaliser=false → aucun loudnorm (mesure + finale)   | `NormaliserLeSon.test_faux_retire_tout_loudnorm`, `SonExecuteNormaliser.test_faux_ne_lance_aucune_passe_loudnorm`, `ChaineProNormaliser.test_faux_ni_mesure_ni_normalisation` | ✅                      |
| normaliser absent → chaîne d'origine (2 passes)       | `NormaliserLeSon.test_absente_…`, `SonExecuteNormaliser.test_absent_lance_la_mesure_et_la_passe_finale`                                                                       | ✅                      |
| normaliser non booléen refusé                         | `NormaliserLeSon.test_valeur_invalide_refusee`                                                                                                                                | ✅                      |
