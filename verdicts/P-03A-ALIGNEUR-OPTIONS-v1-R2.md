VERDICT A CORRIGER sha=48cc3328 (R2) : studio-aligneur/aligneur/son.py:292,331 et image.py:577,605 — 4 mutations de câblage restent vertes (mesure loudnorm toujours lancée, cadence ignorée par executer_passe, normaliser ignoré par executer_son) : ajouter des tests de executer_passe/chaine_pro/executer_son (FFmpeg simulé) ; et image.py:715-737 (cadrage) suppose toujours 25 i/s sur une passe qui peut être à 30 : rendre la cadence dans le résultat de la passe et la refuser ou la gérer au cadrage.

# Relecture R2 indépendante — studio-axion-ia-public, branche `video/P-03A-ALIGNEUR-OPTIONS-v1`

- Tête vérifiée : `48cc3328aaf173f70ee225fd731c259d6589f234` (pas de changement de tête).
- Aucune fiche fournie : jugement sur le diff seul.

## Périmètre du diff

`git diff --stat origin/master...origin/video/P-03A-ALIGNEUR-OPTIONS-v1` : 4 fichiers, +191 / −24.

- `studio-aligneur/aligneur/image.py` (48 lignes changées) : option `parametres.imagesParSec` (entier 12 à 60, absent → 25) pour l'étape « passe » ; extraction pure `commande_encodeur`.
- `studio-aligneur/aligneur/media.py` (+8) : `filtre_preparation(..., images_par_sec=None)`.
- `studio-aligneur/aligneur/son.py` (+47) : option `parametres.normaliser` (booléen, absent → vrai) ; extraction pure `commande_mesure_loudnorm`, `filtre_chaine_pro`, `commande_chaine_pro`.
- `studio-aligneur/tests/test_p03a_options.py` (nouveau, 8 tests).

Petit et cohérent avec le nom de la branche. Ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni aucun secret. Le comportement par défaut est bien préservé (commandes FFmpeg identiques à l'octet près, vérifié par les tests de référence).

## Tests lancés

- `python -m unittest tests.test_p03a_options -v` : 8/8 OK.
- Suite complète `studio-aligneur` (`python -m unittest discover -s tests -t .`, venv avec numpy) : branche `Ran 108 … OK (skipped=29)` ; `origin/master` : `OK (skipped=29)`. Aucune régression. (Sans numpy : 5 erreurs `ModuleNotFoundError: numpy`, identiques sur master.)
- Le diff ne touche que du Python : `npx vitest` ne s'applique pas aux fichiers touchés.
- `npx tsc --noEmit -p .` (dépendances installées par `pnpm install --frozen-lockfile`, magasin dans le dossier temporaire) : 157 erreurs, toutes dans des fichiers TS que le diff ne touche pas (0 fichier `.ts/.tsx` dans le diff). Aucune erreur neuve par construction.

## Mutations (10, code restauré après chacune, `git status` propre, rien poussé)

| #   | Mutation                                                                            | Résultat                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | borne basse `12 <= v` → `11 <= v` (image.py:545)                                    | ROUGE ✅                                                                                                                                  |
| M2  | suppression de la garde `isinstance(valeur, bool)` (image.py:545)                   | vert — **mutant équivalent** : `True`/`False` valent 1/0, déjà refusés par la borne 12. Pas un trou, mais la garde est inutile en l'état. |
| M3  | `if normaliser:` → `if not normaliser:` (son.py:278)                                | ROUGE ✅                                                                                                                                  |
| M4  | `normaliser` absent → `False` (son.py:262)                                          | ROUGE ✅                                                                                                                                  |
| M5  | encodeur `-g` figé à 25 (image.py:514)                                              | ROUGE ✅                                                                                                                                  |
| M10 | borne haute `<= 60` → `<= 61` (image.py:545)                                        | ROUGE ✅                                                                                                                                  |
| M6  | `chaine_pro` mesure loudnorm même si `normaliser=False` (son.py:292)                | **VERT — TROU**                                                                                                                           |
| M7  | `executer_passe` appelle `filtre_preparation(sonde)` sans la cadence (image.py:577) | **VERT — TROU**                                                                                                                           |
| M8  | `executer_passe` appelle `encodeur(...)` sans la cadence (image.py:605)             | **VERT — TROU**                                                                                                                           |
| M9  | `executer_son` n'envoie pas `normaliser` à `chaine_pro` (son.py:331)                | **VERT — TROU**                                                                                                                           |

## À corriger

1. **Le câblage n'est pas testé (M6 à M9).** Les tests n'éprouvent que les fonctions pures. Les promesses écrites en tête du fichier de test — « (b) le même champ à 30 règle la préparation et l'encodeur sur 30 i/s » et « (c) `normaliser=false` retire TOUT `loudnorm` (mesure **et** passe finale) » — ne sont pas tenues par un test : on peut débrancher l'option dans `executer_passe`, `chaine_pro` ou `executer_son` sans qu'aucun test rougisse. À faire : un test de `chaine_pro(..., normaliser=False)` qui patche `mesurer_loudnorm`/`executer` et vérifie que la mesure n'est **pas** appelée et que la commande exécutée n'a pas de `loudnorm` ; un test de `executer_son` et de `executer_passe` avec FFmpeg simulé (`sonder`, `lire_images`, `encodeur`/`subprocess.Popen` patchés) qui vérifie que la cadence 30 / `normaliser=False` arrive bien jusqu'à la commande.
2. **Contrat entre étapes à 30 i/s (image.py:715-760, `executer_cadrage`).** L'étape « cadrage », qui consomme la sortie de la passe (`image-10bits.mp4`), calcule toujours les bornes, `-frames:v`, `-g` et la durée avec `IMAGES_PAR_SEC = 25`. Sur une passe faite à 30 i/s, `-frames:v (f1-f0)` (compté à 25 i/s) lit 25/30 de la durée voulue : chaque plan est raccourci d'environ 17 % et le son monté (`-shortest`) se décale. De plus, le résultat de `executer_passe` ne dit pas à quelle cadence il a été produit, donc l'appelant ne peut ni le savoir ni le transmettre. À faire (au choix, dans cette PR ou explicitement bornée) : rendre `"imagesParSec": cadence` dans le résultat de la passe, et soit faire lire la cadence au cadrage, soit le faire refuser une source dont la cadence n'est pas 25 ; avec un test.
3. (Mineur) La garde `isinstance(valeur, bool)` est redondante avec la borne basse (M2). La garder est acceptable si elle est voulue pour la clarté.

## Rappel

Code du Studio non modifié (lecture seule ; mutations faites dans un clone jetable et annulées).
