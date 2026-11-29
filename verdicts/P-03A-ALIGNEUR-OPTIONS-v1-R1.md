VERDICT OK sha=33c82059 (R1) — 4 fichiers (image.py, media.py, son.py, test_p03a_options.py), 25/25 tests P-03a OK avec numpy, suite studio-aligneur 125 OK (master : 100 OK), 23 mutations sur 24 tuées (1 équivalente)

## Tête

HEAD = 33c82059e641a265af34f62cf712eb7acb90089c (conforme, pas de « TÊTE CHANGÉE »).

## Périmètre

`git diff --stat origin/master...` : 4 fichiers, +785/−46, tous sous `studio-aligneur/`. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec le nom de branche. Le gros du volume (667 lignes) est le fichier de test.

## Vérifications

- Le dépôt Studio est Python pour ce périmètre : vitest et `tsc` ne s'appliquent pas aux fichiers touchés. Lancé à la place : `python3 -m unittest tests.test_p03a_options` (pytest absent).
- Sans numpy : 17 tests sur 25 sont ignorés (« numpy absent »). Avec numpy installé dans un dossier temporaire : 25/25 OK, 0 ignoré.
- Suite complète `studio-aligneur/tests` : 125 tests OK avec le diff, 100 OK sur master. Aucune régression ; 25 tests de plus.
- Défaut inchangé : `imagesParSec` absent → 25 ; `filtre_preparation` sans argument → `fps=25:start_time=0` ; `normaliser` absent → vrai. Chaque cas a un test nommé `test_absent…` / `test_absente_garde_la_ligne_de_commande_d_origine`.
- Les décors sont encodés à 25 i/s (decor.py). Le filtre `fps={cadence}` n'est ajouté qu'à une autre cadence (`test_decor_a_30_est_ramene_a_30_avant_la_decoupe`, `test_decor_a_25_garde_la_commande_d_origine`).

## Mutations (une à la fois, tests P-03a relancés, fichier restauré)

Tuées : filtre fps du décor, `a_mesurer`, `total`, clé `imagesParSec` du résultat, conversion de `decalage_synchro`, `imagesIsolees`, preroll, progression, `-g` du cadrage, durée, début de plan, fin de montage, départ prise, départ décor, secours `preparer`, `pieces_du_plan`, transmission à `decalage_synchro` et à `controles_machine`, mesure d'une image, bornes 12–60, `normaliser` (filtre toujours posé, mesure toujours lancée, contrôle du booléen).
Survivante : retrait du refus explicite des booléens dans `images_par_sec`. Équivalente : `True` vaut 1, hors 12–60, donc déjà refusé par la borne.

## Notes non bloquantes

- `image.py:1022` (contrôle de visage dans `controles_machine`) lit encore la piste finale avec `fps=IMAGES_PAR_SEC`. Elle est choisie par instant en secondes, sans compte en images ; l'effet est nul. Un `fps={cadence}` serait plus cohérent.
- `executer_cadrage` retombe silencieusement sur 25 si `imagesParSec` est invalide (testé : `test_cadence_invalide_retombe_sur_25`), alors que la passe image refuse. Choix défendable : la clé vient du résultat de la passe, pas d'un client.
- Sans fiche, impossible de vérifier « les tests de master à figer sont bien élargis ». Aucun test de master n'est modifié par ce diff ; `controle_ffmpeg.py:189` (contrôle de `filtre_preparation` à 25) reste valable.
