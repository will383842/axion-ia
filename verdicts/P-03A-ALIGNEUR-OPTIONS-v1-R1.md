VERDICT A CORRIGER sha=f01d2f4a (R1) : studio-aligneur/aligneur/image.py:~722 (appel `controles_machine(..., (W, H), cadence)` dans executer_cadrage) et image.py:~872 (`decalage_synchro(chemin, plans, prise, images_par_sec)` dans controles_machine) — aucun test ne prouve ce câblage ; ajouter un test qui passe par executer_cadrage (imagesParSec=30) et vérifie que controles_machine reçoit 30, et un test controles_machine(prise=…, 30) qui vérifie que decalage_synchro reçoit 30.

# Relecture R1 — video/P-03A-ALIGNEUR-OPTIONS-v1 @ f01d2f4a (tête confirmée, pas de « TÊTE CHANGÉE »)

## Périmètre du diff (jugé seul, sans fiche)

4 fichiers, +685/−46 : `aligneur/image.py`, `aligneur/media.py`, `aligneur/son.py`, `tests/test_p03a_options.py`.
Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Petit et cohérent avec le nom de la branche. Les tests existants de master ne sont PAS modifiés ni élargis par ce diff (seul ajout : `test_p03a_options.py`) ; aucune fiche fournie, donc impossible de dire si la fiche promettait d'élargir des tests de master.

## Exécution

- `pytest tests/test_p03a_options.py` : 22 passed, 8 subtests.
- `pytest tests` complet : branche 93 passed / 29 skipped ; master 71 passed / 29 skipped. Aucune régression ; les 29 skips (identiques) tiennent à l'absence de ffmpeg/cv2 ici : les tests dépendant de ffmpeg réel n'ont pas tourné.
- `tsc` / vitest : sans objet, aucun fichier TS touché (dépôt Python).

## Mutations (une à une, sur `test_p03a_options.py`)

Tuées : `-g` du cadrage figé à 25 ; `n % cadence` figé à 25 ; `pieces_du_plan` sans cadence ; preroll à 25 ; durée `cumul / 25` ; `chaine_pro` mesure loudnorm sans condition ; `normaliser` non transmis depuis `executer_son`.

**SURVIVANTES (2) — promesses non prouvées :**

1. `executer_cadrage` : `controles_machine(..., (W, H), cadence)` → `(W, H))` : 22 passed. Les seuils en images (`imagesIsolees`, synchro) retomberaient à 25 en production sans qu'aucun test rougisse. `ControlesALaCadenceDeLaPasse` n'appelle `controles_machine` qu'en direct.
2. `controles_machine` : `decalage_synchro(chemin, plans, prise, images_par_sec)` → sans cadence : 22 passed. Le test synchro appelle `decalage_synchro` directement, jamais via `controles_machine` avec `prise`.

## Autres remarques (non bloquantes)

- `image.py:1022` (vignette, `fps={IMAGES_PAR_SEC}` en dur sur le montage final) et `visages.py` (25 en dur, expose `"imagesParSec": 25`) restent à 25 : cohérent car indépendants de la passe, mais à confirmer par la fiche ; aucun test ne le fige.
- Entrée invalide : `images_par_sec()` refuse (ErreurTravail) côté passe, mais `executer_cadrage` retombe silencieusement sur 25. Asymétrie voulue et testée (`test_cadence_invalide_retombe_sur_25`).
- Tests nommés présents et bons pour : défaut = commande d'origine (image et son), bornes 12/60, rejet des invalides, `normaliser` faux sans loudnorm, décor ramené à la cadence, secours `preparer`.
