VERDICT A CORRIGER sha=73572dbf (R1) : studio-aligneur/aligneur/image.py:~604 (`total = ... * cadence`) et `a_mesurer` (~603) — aucune assertion ne les fige ; remplacer `* cadence` par `* 25` dans `total` laisse les 24 tests verts. Ajouter à PasseEcritLesTranchesALaCadence une assertion sur la progression rendue (valeurs de `progression` à 30 i/s) et sur les indices de mesure `a_mesurer`.

Détail
- Tête : 73572dbf3ab4 (conforme, pas de « TÊTE CHANGÉE »).
- Diff : 4 fichiers, +721/−46 (image.py, media.py, son.py, tests/test_p03a_options.py). Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Cohérent avec le nom de la branche (imagesParSec + normaliser).
- Tests lancés (venv + numpy ; ffmpeg absent, donc tests dépendant de ffmpeg SKIPPÉS) : `unittest tests.test_p03a_options` 24/24 OK ; suite studio-aligneur complète 124 tests OK (29 skipped, ffmpeg). Pas de tsc : le dossier touché est du Python.
- Tests existants de master : AUCUN modifié ni élargi par ce diff (seul le fichier neuf test_p03a_options.py est ajouté). Sans fiche, je n'ai pas pu vérifier « tests de master élargis » ; si la fiche l'annonce, ce n'est pas tenu.
- Mutations (une à la fois, restaurée ensuite ; seul test_p03a_options lancé) :
  - fin_montage à 25 → détectée ; `n % cadence` → 25 : détectée ; `-g` figé à 25 dans le cadrage : détectée ; retrait du `fps=` des morceaux de décor : détectée ; retrait de `"imagesParSec"` du résultat de passe : détectée
  - `total` de progression figé à 25 : SURVIT (d'où A CORRIGER)
- Points non bloquants :
  - image.py:1022 (vignette) lit encore à `fps=25`, en temps et non en indice : sans effet de justesse, mais incohérent.
  - visages.py:239 rend une clé `imagesParSec` valant toujours 25 : même nom que le paramètre, risque de confusion si l'orchestrateur la relaie vers le cadrage.
  - cadrage : une cadence invalide retombe silencieusement sur 25 (testé), alors que la passe image refuse : asymétrie à confirmer.
  - Promesses prouvées par un test nommé : défaut inchangé (commande d'origine), 30 i/s, bornes 12/60, valeur invalide refusée, normaliser absent/faux/vrai/invalide, cadrage avec et sans clé, décor à 30 i/s, secours `preparer`, contrôles et synchro à 30 i/s.
- Note d'exécution : `.git/config` verrouillé dans le bac à sable ; commit créé par commandes git de bas niveau depuis origin/main, arbre de travail non touché.
