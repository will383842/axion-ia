VERDICT A CORRIGER sha=4be3988c (R1) : studio-aligneur/tests/test_p03a_options.py:559 (ControlesALaCadenceDeLaPasse.test_controles_a_30_comptent_en_images_de_30) — `lire_son` n'est pas simulé : `decalage_synchro` appelle FFmpeg (aligneur/son.py:38) sur « x.mov » / « prise.mov » inexistants ; ajouter `mock.patch.object(image, "lire_son", ...)` à côté de `enveloppe_son`.

## Détail

- Tête vérifiée : `4be3988c0ce4d0fbe58cb0fa518867c7b25c6ca7` (pas de « TÊTE CHANGÉE »).
- Diff : 4 fichiers (`studio-aligneur/aligneur/image.py`, `media.py`, `son.py`, `tests/test_p03a_options.py`), +684/−46. Cohérent avec le nom de la branche ; aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.
- Aucun test existant de master n'est modifié (un seul NOUVEAU fichier de tests) ; les tests de master (`test_passe_image.py`, `test_cadrage.py`, `test_synchro.py`…) n'ont pas été relancés ici.
- `tsc` : sans objet (diff 100 % Python).
- Tests lancés (venv numpy 2.5.5 + pytest ; **sans FFmpeg** sur ma machine) : `pytest tests/test_p03a_options.py` → 21 passés, **1 échec**. Sans numpy : 14 sautés sur 22.
- L'échec : le test mocke `enveloppe_son` et `decalage_flux`, mais `decalage_synchro` appelle d'abord `lire_son(chemin, …)` et `lire_son(prise, …)` (image.py:938-939), qui lancent `ffmpeg` : ici `FileNotFoundError: 'ffmpeg'` ; avec FFmpeg présent, ce serait une erreur FFmpeg sur des fichiers inexistants. Le test ne prouve donc pas sa promesse (décalage converti en images à la cadence de la passe : −3 à 25 i/s, −4 à 30 i/s) et contredit la docstring du module (« aucun processus n'est lancé »).
- Le code (image.py:979 `int(round(total * images_par_sec))`) paraît correct ; c'est la preuve qui manque.

## Revue du code (sans fiche)

- `imagesParSec` : absent → 25 ; bool, non-entier ou hors 12–60 → refus non réessayable. Un `30.0` JSON est refusé (cohérent avec « entier »).
- `executer_cadrage` : cadence invalide → repli silencieux sur 25 (la passe, elle, refuse) ; testé (`test_cadence_invalide_retombe_sur_25`), non bloquant.
- Décor : `fps={cadence}` seulement si cadence ≠ 25 ; commande identique à l'ancienne à 25 (`test_decor_a_25_garde_la_commande_d_origine`).
- `normaliser=false` retire mesure et passe loudnorm ; absent → comportement d'origine (`NormaliserLeSon`, `SonExecuteNormaliser`, `ChaineProNormaliser`).
- Mutations : non lancées (test défectueux à corriger d'abord).

OK refusé tant que ce test n'est pas corrigé et relancé (idéalement avec FFmpeg présent).
